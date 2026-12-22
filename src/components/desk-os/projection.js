import {
  LinearFilter,
  Matrix4,
  PerspectiveCamera,
  ShaderMaterial,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const base = '/assets/desk-room/';
export function cameraFor({ eye, target }, fov) {
  const camera = new PerspectiveCamera(fov, 1, 0.01, 20);
  camera.position.fromArray(eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return camera;
}

export function screenPoints(camera, corners) {
  return corners.map((point) => {
    const { x, y } = new Vector3(...point).project(camera);
    return [(1 + x) / 2, (1 - y) / 2];
  });
}

export async function projectRoom(canvas, data, signal, align) {
  const loader = new TextureLoader();
  const [model, a, b] = await Promise.all([
    new GLTFLoader().loadAsync(base + 'room.glb'),
    loader.loadAsync(base + 'projA.webp'),
    loader.loadAsync(base + 'projB.webp'),
  ]);
  if (signal.aborted) return;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  // The baked images already contain the lighting and the display transform.
  for (const map of [a, b]) {
    map.generateMipmaps = false;
    map.minFilter = LinearFilter;
  }
  const cameras = [data.frames[0], data.frames.at(-1)].map((pose) => cameraFor(pose, data.fov));
  const [A, B] = cameras.map((c) => new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
  const material = new ShaderMaterial({
    uniforms: {
      A: { value: A },
      B: { value: B },
      chair: { value: a },
      closeUp: { value: b },
      nearView: { value: 0 },
    },
    vertexShader: `
      uniform mat4 A,B;
      varying vec4 fromA,fromB;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        fromA=A*world; fromB=B*world;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform sampler2D chair,closeUp;
      uniform float nearView;
      varying vec4 fromA,fromB;
      void main(){
        vec2 uvA=.5+.5*fromA.xy/fromA.w;
        vec2 uvB=.5+.5*fromB.xy/fromB.w;
        gl_FragColor=mix(texture2D(chair,uvA),texture2D(closeUp,uvB),nearView);
      }`,
  });
  model.scene.traverse((o) => {
    if (o.isMesh) o.material = material;
  });
  let x = 0,
    y = 0,
    targetX = 0,
    targetY = 0,
    raf = 0;
  function draw(near = false) {
    const camera = cameras[Number(near)];
    camera.position.fromArray(data.frames[near ? 47 : 0].eye);
    camera.position.x += x;
    camera.position.y += y;
    camera.updateMatrixWorld();
    material.uniforms.nearView.value = Number(near);
    const w = Math.min(2304, Math.round(canvas.clientWidth * devicePixelRatio));
    if (w !== canvas.width) renderer.setSize(w, w, false);
    renderer.render(model.scene, camera);
    align(screenPoints(camera, data.corners));
    canvas.style.visibility = 'visible';
  }
  function drift() {
    x += (targetX - x) * 0.17;
    y += (targetY - y) * 0.17;
    draw();
    if (Math.abs(x - targetX) + Math.abs(y - targetY) > 0.00006) raf = requestAnimationFrame(drift);
    else raf = 0;
  }
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf);
      model.scene.traverse((o) => o.geometry?.dispose());
      a.dispose();
      b.dispose();
      material.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  return (near = false, dx, dy) => {
    if (dx !== undefined) {
      targetX = dx;
      targetY = dy;
      if (!raf) raf = requestAnimationFrame(drift);
    } else {
      cancelAnimationFrame(raf);
      raf = x = y = 0;
      draw(near);
    }
  };
}
