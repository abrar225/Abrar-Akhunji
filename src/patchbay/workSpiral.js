import {
  Color, DoubleSide, Mesh, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, ShaderMaterial,
  SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
} from 'three';

const panelWidth = 1.35;
const panelHeight = 1.8;
const radius = 1.8;
const angleStep = .85;
const heightStep = .9;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (value, length) => ((value % length) + length) % length;

const vertexShader = /* glsl */ `
  uniform float bend;
  varying vec2 panelUv;
  void main() {
    panelUv = uv;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    viewPosition.x += sin(uv.y * 3.14159) * bend;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D artwork;
  uniform vec2 crop;
  uniform vec3 backing;
  uniform float focus;
  uniform float loaded;
  varying vec2 panelUv;
  void main() {
    vec2 rounded = abs(panelUv - 0.5) - vec2(0.46, 0.469);
    float edge = length(max(rounded, 0.0)) + min(max(rounded.x, rounded.y), 0.0);
    if (edge > 0.026) discard;
    vec4 pixel = texture2D(artwork, (panelUv - 0.5) * crop + 0.5);
    vec3 color = mix(backing, pixel.rgb, pixel.a * loaded);
    if (!gl_FrontFacing) color = mix(color, backing, 0.76);
    float rim = smoothstep(0.016, 0.024, edge);
    color = mix(color, mix(backing, vec3(0.94, 0.98, 1.0), 0.65), rim * (0.5 + 0.45 * focus));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function mountWorkSpiral({ canvas, viewport, projects, initialIndex, autoRotate, onSelect, onOpen, onPlayingChange, onLost }) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;

  const stage = canvas.parentElement;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, .1, 60);
  const geometry = new PlaneGeometry(panelWidth, panelHeight, 1, 16);
  const loader = new TextureLoader();
  const backing = new Color();
  const bend = { value: 0 };
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const count = projects.length;
  let step = 0;
  let lastScroll = 0;
  let period = 0;
  let bendStrength = .3;
  let position = initialIndex;
  let target = initialIndex;
  let active = initialIndex;
  let frame = 0;
  let lastTime = 0;
  let playing = autoRotate;
  let disposed = false;
  let inView = true;
  let dragging = null;
  let suppressClick = false;
  let leanX = 0;
  let leanY = 0;
  let aimX = 0;
  let aimY = 0;
  let cameraY = 0;
  let over = null;

  const materials = projects.map(project => {
    const uniforms = { bend, backing: { value: backing }, crop: { value: new Vector2(1, 1) }, loaded: { value: 0 }, focus: { value: 0 } };
    uniforms.artwork = { value: loader.load(project.image, texture => {
      if (disposed) return;
      const aspect = texture.image.width / texture.image.height;
      const panelAspect = panelWidth / panelHeight;
      uniforms.crop.value.set(Math.min(1, panelAspect / aspect), Math.min(1, aspect / panelAspect));
      uniforms.loaded.value = 1;
      requestPaint();
    }) };
    uniforms.artwork.value.colorSpace = SRGBColorSpace;
    return new ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: DoubleSide });
  });

  // Short filtered collections still need enough panels for the seam to stay offscreen.
  const panels = Array.from({ length: count * Math.ceil(10 / count) }, (_, slot) => {
    const index = slot % count;
    const mesh = new Mesh(geometry, materials[index]);
    mesh.userData.index = index;
    scene.add(mesh);
    return mesh;
  });

  function requestPaint() {
    if (!disposed && inView && !frame) frame = requestAnimationFrame(paint);
  }

  function readScroll() {
    const top = clamp(viewport.scrollTop, 0, period * 10);
    const delta = top - lastScroll;
    if (!delta || !step) return;
    move(delta / step);

    // Recenter only the native scroll range. The scene keeps its continuous position.
    lastScroll = top;
    if (top < period || top > period * 9) {
      viewport.scrollTop = period * 5 + wrap(top, period);
      lastScroll = viewport.scrollTop;
    }
  }

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const narrow = width < 640;
    const nextStep = narrow ? 190 : 240;
    if (nextStep !== step) {
      step = nextStep;
      period = count * step;
      viewport.style.setProperty('--work-scroll-space', `${period * 10}px`);
      viewport.scrollTop = period * 5;
      lastScroll = viewport.scrollTop;
    }
    const pixelRatio = Math.min(window.devicePixelRatio, narrow ? 1.5 : 1.75);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    const size = renderer.getSize(pointer);
    if (size.x !== width || size.y !== height) renderer.setSize(width, height, false);
    camera.aspect = width / height;
    cameraY = narrow ? -.17 : 0;
    camera.position.set(0, cameraY, narrow ? 9.15 : 8.2);
    camera.setViewOffset(width, height, narrow ? 0 : -Math.min(38, width * .033), 0, width, height);
    bendStrength = narrow ? .18 : .34;
    requestPaint();
  }

  function paint(now) {
    frame = 0;
    const dt = Math.min(34, lastTime ? now - lastTime : 16.7);
    lastTime = now;
    if (playing) target += dt * .00032;
    const wholeTurns = Math.trunc(position / panels.length);
    if (wholeTurns) {
      const shift = wholeTurns * panels.length;
      position -= shift;
      target -= shift;
    }
    const remaining = target - position;
    position = Math.abs(remaining) < .001 ? target : position + remaining * (1 - Math.exp(-dt / 150));
    const wobble = clamp(target - position, -1, 1) * bendStrength;
    bend.value += (wobble - bend.value) * (1 - Math.exp(-dt / 140));
    if (wobble === 0 && Math.abs(bend.value) < .001) bend.value = 0;

    const ease = 1 - Math.exp(-dt / 135);
    leanX += (aimX - leanX) * ease;
    leanY += (aimY - leanY) * ease;
    camera.position.x = leanX * .35;
    camera.position.y = cameraY + leanY * .16;

    const half = panels.length / 2;
    for (const [index, panel] of panels.entries()) {
      const distance = index - position;
      const slot = wrap(distance + half, panels.length) - half;
      const angle = slot * angleStep;
      panel.position.set(-Math.sin(angle) * radius, slot * heightStep, Math.cos(angle) * radius);
      panel.rotation.y = -angle;
    }
    const index = wrap(Math.round(position), count);
    if (index !== active) {
      active = index;
      onSelect(index);
    }
    materials.forEach((material, index) => { material.uniforms.focus.value = Number(index === active); });
    renderer.render(scene, camera);
    // The front project opens. Everything else can only be turned.
    canvas.dataset.cursorNow = over && !dragging && panelAt(over)?.userData.index === active ? 'Open' : '';
    const leaning = Math.abs(aimX - leanX) + Math.abs(aimY - leanY) > .005;
    if (playing || position !== target || bend.value || leaning) requestPaint();
    else lastTime = 0;
  }

  function move(delta) {
    target += delta;
    requestPaint();
  }

  function goTo(index) {
    const rounded = Math.round(position);
    target = rounded + wrap(index - rounded + count / 2, count) - count / 2;
    requestPaint();
  }

  function stepBy(direction) {
    target = Math.round(target) + direction;
    requestPaint();
  }

  function togglePreview() {
    playing = !playing;
    onPlayingChange(playing);
    if (playing) requestPaint();
    else goTo(active);
  }

  function updateTheme() {
    backing.set(getComputedStyle(stage).getPropertyValue('--home-horizon').trim() || '#aac3dc');
    requestPaint();
  }

  function dragStart(event) {
    suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    dragging = { id: event.pointerId, start: event.clientY, y: event.clientY, time: event.timeStamp, velocity: 0, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }

  function panelAt({ x, y }) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((x - bounds.left) / bounds.width * 2 - 1, 1 - (y - bounds.top) / bounds.height * 2);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(panels, false)[0]?.object;
  }

  function pointerMove(event) {
    if (event.pointerType !== 'mouse') return;
    over = { x: event.clientX, y: event.clientY };
    if (dragging?.id === event.pointerId) {
      const y = event.clientY;
      if (!dragging.moved && Math.abs(y - dragging.start) < 6) return;
      dragging.moved = true;
      canvas.dataset.dragging = 'true';
      const delta = dragging.y - y;
      dragging.velocity = delta / Math.max(8, event.timeStamp - dragging.time);
      dragging.y = y;
      dragging.time = event.timeStamp;
      move(delta / step);
      return;
    }
    const bounds = canvas.getBoundingClientRect();
    aimX = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    aimY = 1 - (event.clientY - bounds.top) / bounds.height * 2;
    requestPaint();
  }

  function dragEnd(event) {
    if (dragging?.id !== event.pointerId) return;
    suppressClick = dragging.moved;
    if (dragging.moved && event.type === 'pointerup' && event.timeStamp - dragging.time < 90) {
      move(clamp(dragging.velocity * 120 / step, -1.5, 1.5));
    }
    dragging = null;
    delete canvas.dataset.dragging;
  }

  function pointerLeave() {
    over = null;
    aimX = 0;
    aimY = 0;
    requestPaint();
  }

  function pick(event) {
    if (suppressClick) return;
    const panel = panelAt({ x: event.clientX, y: event.clientY });
    if (!panel) return;
    const { index } = panel.userData;
    if (index === active) onOpen(index);
    else goTo(index);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    visibility.disconnect();
    viewport.removeEventListener('scroll', readScroll);
    canvas.removeEventListener('pointerdown', dragStart);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', dragEnd);
    canvas.removeEventListener('pointercancel', dragEnd);
    canvas.removeEventListener('pointerleave', pointerLeave);
    canvas.removeEventListener('click', pick);
    canvas.removeEventListener('webglcontextlost', handleLoss);
    cancelAnimationFrame(frame);
    viewport.style.removeProperty('--work-scroll-space');
    geometry.dispose();
    for (const material of materials) {
      material.uniforms.artwork.value.dispose();
      material.dispose();
    }
    renderer.dispose();
  }

  function handleLoss() {
    dispose();
    onLost();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) requestPaint();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
    }
  });
  visibility.observe(viewport);
  viewport.addEventListener('scroll', readScroll, { passive: true });
  canvas.addEventListener('pointerdown', dragStart);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', dragEnd);
  canvas.addEventListener('pointercancel', dragEnd);
  canvas.addEventListener('pointerleave', pointerLeave);
  canvas.addEventListener('click', pick);
  canvas.addEventListener('webglcontextlost', handleLoss);
  resize();
  updateTheme();
  return { goTo, stepBy, togglePreview, updateTheme, dispose };
}
