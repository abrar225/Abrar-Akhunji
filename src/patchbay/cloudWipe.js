import { Camera, Color, Mesh, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderer } from 'three';

const vertexShader = /* glsl */ `
  varying vec2 uvOnScreen;

  void main() {
    uvOnScreen = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 uvOnScreen;
  uniform float progress;
  uniform float aspect;
  uniform float rain;
  uniform vec3 base;
  uniform vec3 middle;
  uniform vec3 light;

  float grain(vec2 point) {
    return fract(sin(dot(point, vec2(41.7, 263.3))) * 18727.937);
  }

  float billow(vec2 point) {
    vec2 cell = floor(point);
    vec2 f = fract(point);
    vec2 curve = f * f * (3.0 - 2.0 * f);
    vec2 row = vec2(mix(grain(cell), grain(cell + vec2(1.0, 0.0)), curve.x),
                    mix(grain(cell + vec2(0.0, 1.0)), grain(cell + vec2(1.0, 1.0)), curve.x));
    return mix(row.x, row.y, curve.y);
  }

  void main() {
    vec2 p = uvOnScreen * vec2(aspect, 1.0);
    float cloud = billow(p * 3.8 + vec2(4.0, progress * 1.6));
    float wisps = billow(p * 10.5 - vec2(progress, 1.7));
    float edge = uvOnScreen.y + (cloud - 0.5) * 0.27 + (wisps - 0.5) * 0.09;
    float entering = mix(-0.29, 1.29, min(progress * 2.0, 1.0));
    float exiting = mix(-0.29, 1.29, max(progress * 2.0 - 1.0, 0.0));
    float density = smoothstep(-0.055, 0.085, entering - edge) - smoothstep(-0.055, 0.085, exiting - edge);
    vec3 color = mix(base, middle, smoothstep(0.13, 0.9, cloud * 0.7 + wisps * 0.3));
    color = mix(color, light, smoothstep(0.47, 0.96, cloud) * 0.58);

    if (rain > 0.0) {
      vec2 falling = vec2(p.x + p.y * 0.19, p.y + progress * 1.3) * vec2(120.0, 20.0);
      vec2 streak = fract(falling);
      float drops = (1.0 - smoothstep(0.01, 0.1, streak.x)) * smoothstep(0.38, 0.94, streak.y);
      color = mix(color, light, drops * rain * 0.14);
    }

    gl_FragColor = vec4(color, density);
    #include <colorspace_fragment>
  }
`;

export function createCloudWipe(canvas) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!context) return null;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: false });
  const scene = new Scene();
  const camera = new Camera();
  const geometry = new PlaneGeometry(2, 2);
  const uniforms = {
    progress: { value: 0 }, aspect: { value: 1 }, rain: { value: 0 },
    base: { value: new Color() }, middle: { value: new Color() }, light: { value: new Color() },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  renderer.compile(scene, camera);

  return {
    prepare(shell, weather) {
      const { innerWidth: width, innerHeight: height } = window;
      // The soft edge paints cleanly below native resolution.
      const ratio = Math.min(1, 960 / width, 600 / height);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      const palette = getComputedStyle(shell);
      uniforms.aspect.value = width / height;
      uniforms.base.value.set(palette.getPropertyValue('--home-horizon').trim());
      uniforms.middle.value.set(palette.getPropertyValue('--home-paper').trim());
      uniforms.light.value.set(palette.getPropertyValue('--home-line').trim());
      uniforms.rain.value = Number(weather === 'rainy' || weather === 'rainy-night');
    },
    paint(progress) {
      uniforms.progress.value = progress;
      renderer.render(scene, camera);
    },
    dispose() {
      material.dispose();
      geometry.dispose();
      renderer.dispose();
    },
  };
}
