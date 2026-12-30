import {
  CanvasTexture, Color, DoubleSide, Euler, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster,
  Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three';

const TAU = Math.PI * 2;
const FOV = 30;
const VIEW = 2 * Math.tan(FOV * Math.PI / 360);
const FIGURE_HEIGHT = 5;
const FIGURE_REACH = new Vector3(1.35, 2.7, 1.1);
const ORBIT_RADIUS = 4.3;
const CARD_CURVE = 2.7;
const DRAG_START = 6;
const SCROLL_TURN = 3.1;
const cardSizes = { project: [1.62, 1.3], paper: [1.16, 1.24], photo: [1.08, 1.44] };
const paperInks = { Award: '#a8321a', Certificate: '#202eb0', Hackathon: '#174c76' };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const smooth = value => value * value * (3 - 2 * value);
const wrapAngle = angle => ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI;
const approach = (rate, dt) => 1 - Math.exp(-rate * dt);

const cardVertex = /* glsl */ `
  uniform float bend;
  varying vec2 cardUv;
  varying float depth;
  void main() {
    cardUv = uv;
    vec3 shaped = position;
    shaped.z -= bend * (uv.x - .5) * (uv.x - .5) * 3.0;
    shaped.x += bend * sin(uv.y * 3.14159) * .12;
    vec4 view = modelViewMatrix * vec4(shaped, 1.0);
    depth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`;

const cardFragment = /* glsl */ `
  uniform sampler2D artwork;
  uniform vec2 size;
  uniform vec3 haze;
  uniform float light;
  uniform float loaded;
  uniform float focus;
  uniform vec2 fog;
  varying vec2 cardUv;
  varying float depth;
  void main() {
    vec2 point = (cardUv - .5) * size;
    vec2 corner = abs(point) - size * .5 + .05;
    float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - .05;
    float alpha = 1.0 - smoothstep(-fwidth(edge) * 1.5, 0.0, edge);
    if (alpha < .02) discard;
    vec2 face = gl_FrontFacing ? cardUv : vec2(1.0 - cardUv.x, cardUv.y);
    vec3 color = texture2D(artwork, face).rgb * light;
    if (!gl_FrontFacing) color = mix(color, haze, .1);
    color = mix(color, haze, smoothstep(fog.x, fog.y, depth) * .2);
    color += focus * .035;
    gl_FragColor = vec4(color, alpha * loaded);
    #include <colorspace_fragment>
  }
`;

// The portrait stays one flat drawing. Depth, trailing legs and the moving coat hem come from here.
const figureVertex = /* glsl */ `
  uniform float time;
  uniform float alive;
  uniform float loose;
  varying vec2 figureUv;
  void main() {
    figureUv = uv;
    vec3 shaped = position;
    float across = uv.x * 2.0 - 1.0;
    shaped.z += .3 * sqrt(max(0.0, 1.0 - across * across)) * alive;
    float leg = clamp((.45 - uv.y) / .45, 0.0, 1.0);
    leg *= leg;
    float side = smoothstep(.32, .56, uv.x) * 2.0 - 1.0;
    float kick = sin(time * .8 + side * 1.25);
    shaped.x += alive * leg * (kick * mix(.035, .16, loose) + side * loose * .1);
    shaped.z += alive * leg * (kick * side * mix(.12, .5, loose) - loose * .75);
    shaped.y += alive * leg * loose * (.12 + side * .13);
    float hem = smoothstep(.4, .5, uv.y) * smoothstep(.66, .56, uv.y) * smoothstep(.12, .85, abs(across));
    shaped.x += alive * hem * sin(time * 1.5 + uv.y * 9.0) * mix(.018, .06, loose);
    shaped.z += alive * hem * cos(time * 1.2 + uv.y * 7.0) * mix(.05, .16, loose);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(shaped, 1.0);
  }
`;

const figureFragment = /* glsl */ `
  uniform sampler2D artwork;
  uniform float light;
  uniform float shown;
  varying vec2 figureUv;
  void main() {
    vec4 pixel = texture2D(artwork, figureUv);
    if (pixel.a < .03) discard;
    gl_FragColor = vec4(pixel.rgb * light, pixel.a * shown);
    #include <colorspace_fragment>
  }
`;

function cardGeometry([width, height]) {
  const geometry = new PlaneGeometry(width, height, 20, 6);
  const points = geometry.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const angle = points.getX(index) / CARD_CURVE;
    points.setX(index, Math.sin(angle) * CARD_CURVE);
    points.setZ(index, (Math.cos(angle) - 1) * CARD_CURVE);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

function wrapText(context, text, x, y, width, lineHeight, maxLines) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (context.measureText(next).width > width && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.slice(0, maxLines).forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
  return y + Math.min(lines.length, maxLines) * lineHeight;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function drawCover(context, image, x, y, width, height) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  context.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2,
    cropWidth, cropHeight, x, y, width, height);
}

async function printCard(card) {
  const [width, height] = cardSizes[card.kind].map(side => Math.round(side * 460));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f7fbff';
  context.fillRect(0, 0, width, height);
  context.textBaseline = 'top';
  const edge = 20;

  if (card.kind === 'paper') {
    context.fillStyle = paperInks[card.label] ?? '#174c76';
    context.fillRect(0, 0, width, 92);
    context.fillStyle = '#f7fbff';
    context.font = '30px "Patch Mono", monospace';
    context.fillText(card.label, 34, 31);
    context.fillStyle = '#102c49';
    context.font = '700 62px "Patch Display", sans-serif';
    const end = wrapText(context, card.title, 34, 146, width - 68, 64, 4);
    context.fillStyle = '#38556f';
    context.font = '27px "Patch Sans", sans-serif';
    wrapText(context, card.meta, 34, end + 24, width - 68, 36, 4);
    return canvas;
  }

  const image = await loadImage(card.image);
  const strip = card.kind === 'project' ? 92 : 62;
  drawCover(context, image, edge, edge, width - edge * 2, height - edge - strip);
  context.fillStyle = '#102c49';
  if (card.kind === 'project') {
    let size = 40;
    do context.font = `700 ${size--}px "Patch Display", sans-serif`;
    while (context.measureText(card.title).width > width - edge * 2 && size > 22);
    context.fillText(card.title, edge + 2, height - strip + (strip - size) / 2 - 3);
  } else {
    context.font = '25px "Patch Mono", monospace';
    context.fillText(card.meta, edge + 2, height - strip + 19);
  }
  return canvas;
}

export function mountGravityScene({ canvas, slot, cards, figure, progress, onFront, onOpen, onReady, onLost }) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;

  const stage = canvas.parentElement;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, .1, 80);
  const raycaster = new Raycaster();
  const haze = { value: new Color('#9cd2f4') };
  const light = { value: 1 };
  const bend = { value: 0 };
  const fog = { value: new Vector2(12, 24) };
  const geometries = {};
  const pointer = new Vector2();
  const tilt = new Quaternion();
  const turned = new Quaternion();
  const aim = new Quaternion();
  const euler = new Euler();
  const target = new Vector3();
  const push = new Vector3();
  const up = new Vector3(0, 1, 0);
  const step = TAU / cards.length;

  let width = 1;
  let height = 1;
  let narrow = false;
  let start = { x: 0, y: 0, height: 1 };
  let free = false;
  let loose = 0;
  let hold = 1.6;
  let time = 0;
  let turn = SCROLL_TURN * -.5;
  // Halfway through the scroll the first card faces the visitor.
  let wantedTurn = SCROLL_TURN * -.5;
  let spin = 0;
  let previousAngle = turn;
  let front = -1;
  let frame = 0;
  let lastTime = 0;
  let inView = true;
  let ready = false;
  let disposed = false;
  let drag = null;
  let suppressClick = false;
  let distance = 13;
  let cardScale = 1;
  const lean = { x: 0, y: 0, aimX: 0, aimY: 0 };
  const body = { position: new Vector3(), velocity: new Vector3(), roll: 0, yaw: 0, twist: 0 };

  const items = cards.map((card, index) => {
    const size = cardSizes[card.kind];
    geometries[card.kind] ??= cardGeometry(size);
    const material = new ShaderMaterial({
      uniforms: { artwork: { value: null }, size: { value: new Vector2(...size) }, loaded: { value: 0 }, focus: { value: 0 }, haze, light, bend, fog },
      vertexShader: cardVertex, fragmentShader: cardFragment, side: DoubleSide, transparent: true,
    });
    const mesh = new Mesh(geometries[card.kind], material);
    const angle = index * step;
    mesh.position.set(Math.sin(angle) * 9, 5 + Math.cos(angle) * 3, -16);
    mesh.visible = false;
    mesh.userData.index = index;
    scene.add(mesh);
    return { index, card, mesh, material, velocity: new Vector3(), phase: index * 2.399, arrived: 0 };
  });

  const figureMaterial = new ShaderMaterial({
    uniforms: { artwork: { value: null }, time: { value: 0 }, alive: { value: 0 }, loose: { value: 0 }, shown: { value: 1 }, light },
    vertexShader: figureVertex, fragmentShader: figureFragment, side: DoubleSide, transparent: true,
  });
  const figureGeometry = new PlaneGeometry(FIGURE_HEIGHT * figure.width / figure.height, FIGURE_HEIGHT, 20, 48);
  const person = new Mesh(figureGeometry, figureMaterial);
  person.visible = false;
  scene.add(person);

  function keepTexture(uniforms, texture) {
    if (disposed) {
      texture.dispose();
      return false;
    }
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    uniforms.artwork.value = texture;
    renderer.initTexture(texture);
    return true;
  }

  async function load() {
    const texture = await new TextureLoader().loadAsync(figure.src);
    if (!keepTexture(figureMaterial.uniforms, texture)) return;
    person.visible = true;
    ready = true;
    queue();
    onReady();
    await Promise.allSettled(['700 40px "Patch Display"', '27px "Patch Sans"', '30px "Patch Mono"'].map(font => document.fonts.load(font)));
    // One card at a time keeps texture uploads out of a single long frame.
    for (const item of items) {
      if (disposed) return;
      try {
        const art = await printCard(item.card);
        if (!keepTexture(item.material.uniforms, new CanvasTexture(art))) return;
        item.mesh.visible = true;
      } catch { /* A missing image leaves one gap; the page still lists the project. */ }
    }
  }

  function allowed() {
    return ready && inView && !document.hidden && progress.current.cover < 1 && !document.getElementById('patch-menu')?.open;
  }

  function queue() {
    if (!disposed && !frame && allowed()) frame = requestAnimationFrame(paint);
  }

  function rest() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }

  function resize() {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    narrow = width < 1000 && height > width;
    const pixelRatio = Math.min(devicePixelRatio || 1, narrow ? 1.5 : 1.75);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const bounds = stage.getBoundingClientRect();
    const place = slot.getBoundingClientRect();
    start = { x: place.left - bounds.left + place.width / 2, y: place.top - bounds.top + place.height / 2, height: place.height };
    queue();
  }

  function frameCamera(arrive) {
    const short = height < 560 && !narrow;
    const personHeight = mix(start.height, height * (narrow ? .54 : short ? .56 : .7), arrive);
    const x = mix(start.x, width / 2, arrive);
    const y = mix(start.y, height * (narrow ? .42 : short ? .48 : .455), arrive);
    distance = FIGURE_HEIGHT * height / (personHeight * VIEW);
    camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
    camera.position.set(lean.x * .9, lean.y * .45, distance);
    camera.lookAt(0, 0, 0);
    fog.value.set(distance + .5, distance + 9);
  }

  function orbitPlace(item, arrive, radius) {
    const angle = item.index * step + turn;
    target.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius).applyQuaternion(tilt);
    target.y += Math.sin(time * .7 + item.phase) * .05;
    aim.copy(tilt).multiply(turned.setFromAxisAngle(up, angle));
    return angle;
  }

  function floatFree(item, dt) {
    const { mesh, velocity, phase } = item;
    const spot = mesh.position;
    if (drag?.item !== item) {
      velocity.x += Math.cos(time * .31 + phase) * .16 * dt;
      velocity.y += Math.sin(time * .37 + phase * 1.7) * .16 * dt;
      velocity.z += Math.cos(time * .23 + phase * .6) * .12 * dt;

      push.copy(spot).sub(body.position).divide(FIGURE_REACH);
      const inside = push.length();
      if (inside < 1) velocity.addScaledVector(push.normalize(), (1 - inside) * 5 * dt);
      for (const other of items) {
        if (other === item) continue;
        // Cards at different depths still overlap on screen, so depth counts for less.
        push.copy(spot).sub(other.mesh.position);
        push.z *= .45;
        const gap = push.length();
        const room = 2.05 * cardScale;
        if (gap > .001 && gap < room) velocity.addScaledVector(push.divideScalar(gap), (room - gap) * 2.4 * dt);
      }

      const reach = (distance - spot.z) * VIEW / 2;
      const limitX = Math.max(.5, reach * camera.aspect - .8 * cardScale);
      const middle = -reach * .1;
      const limitY = Math.max(.6, reach * .74 - .5 * cardScale);
      const deep = narrow ? -2.2 : -.6;
      if (Math.abs(spot.x) > limitX) velocity.x -= (spot.x - Math.sign(spot.x) * limitX) * 5 * dt;
      const high = spot.y - middle;
      if (Math.abs(high) > limitY) velocity.y -= (high - Math.sign(high) * limitY) * 5 * dt;
      const near = spot.z - deep;
      if (Math.abs(near) > 3) velocity.z -= (near - Math.sign(near) * 3) * 4 * dt;
      velocity.multiplyScalar(Math.exp(-dt * .55)).clampLength(0, 9);
      spot.addScaledVector(velocity, dt);
    }
    euler.set(
      Math.sin(time * .29 + phase) * .34 - clamp(velocity.y * .14, -.8, .8),
      Math.sin(time * .23 + phase * 1.3) * .5 + clamp(velocity.x * .16, -1, 1),
      Math.sin(time * .19 + phase * 2.1) * .3,
    );
    mesh.quaternion.slerp(aim.setFromEuler(euler), approach(2.2, dt));
  }

  function movePerson(dt) {
    if (drag?.item !== body) {
      const homeY = Math.sin(time * 1.02) * mix(.05, .16, loose);
      const homeX = Math.sin(time * .43) * .18 * loose;
      body.velocity.x += ((homeX - body.position.x) * 7 - body.velocity.x * 2.4) * dt;
      body.velocity.y += ((homeY - body.position.y) * 7 - body.velocity.y * 2.4) * dt;
      body.position.addScaledVector(body.velocity, dt);
    }
    body.twist *= Math.exp(-dt * .9);
    body.yaw += body.twist * dt;
    if (Math.abs(body.twist) < .6) body.yaw += (Math.round(body.yaw / TAU) * TAU - body.yaw) * approach(1.6, dt);
    const alive = figureMaterial.uniforms.alive.value;
    body.roll = loose * (-.24 + Math.sin(time * .36) * .12) - clamp(body.velocity.x * .05, -.35, .35);
    person.position.copy(body.position).multiplyScalar(alive);
    person.rotation.set((lean.y * -.06 + loose * Math.sin(time * .31) * .14) * alive,
      body.yaw + (lean.x * .24 + Math.sin(time * .47) * mix(.05, .2, loose)) * alive, body.roll * alive);
  }

  function paint(now) {
    frame = 0;
    if (!allowed()) {
      lastTime = 0;
      return;
    }
    const dt = lastTime ? Math.min((now - lastTime) / 1000, .034) : 1 / 60;
    lastTime = now;
    time += dt;

    const travel = progress.current.travel;
    const arrive = smooth(clamp(travel / .42, 0, 1));
    const ease = approach(7, dt);
    lean.x += (lean.aimX - lean.x) * ease;
    lean.y += (lean.aimY - lean.y) * ease;
    loose += (Number(free) - loose) * approach(2.4, dt);
    cardScale = mix(1, narrow ? .66 : .94, loose);
    hold += (free ? 0 : 16 - hold) * approach(1.1, dt);
    figureMaterial.uniforms.time.value = time;
    figureMaterial.uniforms.alive.value = Math.min(1, figureMaterial.uniforms.alive.value + dt / 1.4);
    figureMaterial.uniforms.loose.value = loose;

    if (drag?.kind !== 'ring') {
      wantedTurn += spin * dt;
      spin *= Math.exp(-dt * 2.1);
    }
    const angle = wantedTurn + travel * SCROLL_TURN;
    turn += (angle - turn) * approach(9, dt);
    const speed = clamp((turn - previousAngle) / dt, -4, 4);
    previousAngle = turn;
    bend.value += (speed * .07 * (1 - loose) - bend.value) * approach(8, dt);

    frameCamera(arrive);
    const radius = mix(narrow ? 6.2 : 7.4, ORBIT_RADIUS, arrive);
    tilt.setFromEuler(euler.set(mix(narrow ? .3 : .48, .25, arrive) + lean.y * .04, 0, mix(0, .11, arrive) + lean.x * .02));
    movePerson(dt);

    let nearest = -1;
    let best = -2;
    for (const item of items) {
      const itemAngle = orbitPlace(item, arrive, radius);
      if (free) floatFree(item, dt);
      else {
        item.mesh.position.lerp(target, approach(hold, dt));
        item.mesh.quaternion.slerp(aim, approach(hold, dt));
        if (Math.cos(itemAngle) > best) {
          best = Math.cos(itemAngle);
          nearest = item.index;
        }
      }
      const { loaded, focus } = item.material.uniforms;
      item.mesh.scale.setScalar(cardScale);
      if (item.mesh.visible) item.arrived = Math.min(1, item.arrived + dt * 2.2);
      // Near cards wait until the introduction has left, so they never cover it.
      loaded.value = item.arrived * clamp(arrive * 9 - 1 - item.mesh.position.z * .5, 0, 1);
      focus.value += (Number(item.index === front) - focus.value) * ease;
    }
    if (nearest >= 0) setFront(nearest);
    renderer.render(scene, camera);
    queue();
  }

  function setFront(index) {
    if (front === index) return;
    front = index;
    onFront(index);
  }

  function readPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
  }

  function hit(event) {
    readPointer(event);
    raycaster.setFromCamera(pointer, camera);
    const found = raycaster.intersectObjects([...items.filter(item => item.material.uniforms.loaded.value > .4).map(item => item.mesh), person], false);
    for (const { object, uv } of found) {
      if (object !== person) return items[object.userData.index];
      // Ignore the transparent corners of the portrait.
      if (Math.abs(uv.x - .5) < .36) return body;
    }
    return null;
  }

  function pointAtDepth(event, z) {
    readPointer(event);
    raycaster.setFromCamera(pointer, camera);
    const { origin, direction } = raycaster.ray;
    return push.copy(direction).multiplyScalar((z - origin.z) / direction.z).add(origin);
  }

  function dragStart(event) {
    suppressClick = false;
    if (!event.isPrimary || event.button !== 0 || drag) return;
    const item = free ? hit(event) : null;
    drag = { id: event.pointerId, kind: item ? 'item' : 'ring', item, startX: event.clientX, startY: event.clientY, x: event.clientX,
      time: event.timeStamp, moved: false, touch: event.pointerType !== 'mouse' };
    if (!item) return;
    const spot = item === body ? body.position : item.mesh.position;
    drag.depth = spot.z;
    drag.grip = new Vector3().copy(spot).sub(pointAtDepth(event, spot.z));
    item.velocity.set(0, 0, 0);
    drag.velocity = new Vector3();
  }

  function pointerMove(event) {
    if (event.pointerType === 'mouse' && !drag) {
      readPointer(event);
      lean.aimX = pointer.x;
      lean.aimY = pointer.y;
      const found = hit(event);
      canvas.dataset.grab = String(Boolean(free ? found : true));
      const card = found && found !== body && found.index === front ? cards[front] : null;
      canvas.dataset.cursorNow = card?.path || card?.href ? 'Open' : '';
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved) {
      if (Math.hypot(dx, event.clientY - drag.startY) < DRAG_START) return;
      drag.moved = true;
      canvas.setPointerCapture(event.pointerId);
      canvas.dataset.dragging = 'true';
    }
    const elapsed = Math.max((event.timeStamp - drag.time) / 1000, .008);
    if (drag.kind === 'ring') {
      const delta = (event.clientX - drag.x) / Math.max(420, width * .5) * 2.4;
      wantedTurn += delta;
      spin = clamp(mix(spin, delta / elapsed, .5), -5, 5);
    } else {
      const spot = drag.item === body ? body.position : drag.item.mesh.position;
      const next = pointAtDepth(event, drag.depth).add(drag.grip);
      const { velocity } = drag;
      velocity.lerp(target.copy(next).sub(spot).divideScalar(elapsed), .45).clampLength(0, 9);
      spot.copy(next);
      drag.item.velocity.copy(velocity);
    }
    drag.x = event.clientX;
    drag.time = event.timeStamp;
  }

  function dragEnd(event) {
    if (drag?.id !== event.pointerId) return;
    const { item, kind, moved, time: last } = drag;
    suppressClick = moved;
    const thrown = event.type === 'pointerup' && event.timeStamp - last < 90;
    if (moved && !thrown) {
      if (kind === 'ring') spin = 0;
      else item.velocity.set(0, 0, 0);
    }
    if (moved && item === body) body.twist = clamp(body.velocity.x * .9, -7, 7);
    drag = null;
    delete canvas.dataset.dragging;
  }

  function pointerLeave() {
    if (!drag) lean.aimX = lean.aimY = 0;
  }

  function pick(event) {
    if (suppressClick) return;
    const item = hit(event);
    if (item === body) body.twist = 5.5;
    if (!item || item === body) return;
    if (item.index === front) onOpen(item.index);
    else if (free) {
      setFront(item.index);
      item.velocity.z += 3;
    } else face(item.index);
  }

  function face(index) {
    spin = 0;
    wantedTurn += wrapAngle(-index * step - (wantedTurn + progress.current.travel * SCROLL_TURN));
  }

  function stepBy(direction) {
    const next = (Math.max(0, front) + direction + cards.length) % cards.length;
    if (free) {
      setFront(next);
      items[next].velocity.z += 3;
    } else face(next);
  }

  function setFree(value) {
    if (free === value) return;
    free = value;
    if (free) {
      for (const { mesh, velocity, phase } of items) {
        velocity.copy(mesh.position).normalize().multiplyScalar(.5);
        velocity.y += .7 + Math.sin(phase) * .7;
        velocity.z -= mesh.position.z * .45;
      }
      body.velocity.y += 1.1;
    } else {
      hold = .6;
      drag = null;
      delete canvas.dataset.dragging;
    }
    queue();
  }

  function setTheme(weather) {
    haze.value.set(getComputedStyle(stage).getPropertyValue('--air-haze').trim() || '#9cd2f4');
    light.value = { sunlight: 1, rainy: .93, moonlight: .8, 'rainy-night': .74 }[weather] ?? 1;
    queue();
  }

  function visibility() {
    if (document.hidden) rest();
    else queue();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    rest();
    size.disconnect();
    viewport.disconnect();
    menuWatch.disconnect();
    window.removeEventListener('scroll', queue);
    document.removeEventListener('visibilitychange', visibility);
    canvas.removeEventListener('pointerdown', dragStart);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', dragEnd);
    canvas.removeEventListener('pointercancel', dragEnd);
    canvas.removeEventListener('pointerleave', pointerLeave);
    canvas.removeEventListener('click', pick);
    canvas.removeEventListener('webglcontextlost', handleLoss);
    for (const { material } of items) {
      material.uniforms.artwork.value?.dispose();
      material.dispose();
    }
    figureMaterial.uniforms.artwork.value?.dispose();
    figureMaterial.dispose();
    figureGeometry.dispose();
    Object.values(geometries).forEach(geometry => geometry.dispose());
    renderer.dispose();
  }

  function handleLoss(event) {
    event.preventDefault();
    dispose();
    onLost();
  }

  const size = new ResizeObserver(resize);
  size.observe(stage);
  size.observe(slot);
  const viewport = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) queue();
    else rest();
  });
  viewport.observe(stage);
  const menuWatch = new MutationObserver(queue);
  const menu = document.getElementById('patch-menu');
  if (menu) menuWatch.observe(menu, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('scroll', queue, { passive: true });
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('pointerdown', dragStart);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', dragEnd);
  canvas.addEventListener('pointercancel', dragEnd);
  canvas.addEventListener('pointerleave', pointerLeave);
  canvas.addEventListener('click', pick);
  canvas.addEventListener('webglcontextlost', handleLoss);
  resize();
  load().catch(() => {
    dispose();
    onLost();
  });
  return { stepBy, setFree, setTheme, dispose };
}
