import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createStage, model } from '../kit/stage3d';
import { mix, seeded } from '../kit/loop';
import { desk, props } from './tracks';
import { liveries } from './race';

const moods = {
  day: { sky: '#cfe3f2', sun: '#fff3dc', power: 3, fill: 0.75, wall: '#dfe7ea', desk: '#c89a68', road: '#2b3a55', rail: '#ff6a3a', trim: '#fff6e0', glow: 0.25, window: '#d9efff', from: [90, 120, 60] },
  evening: { sky: '#f0b48c', sun: '#ffb878', power: 3.3, fill: 0.5, wall: '#e7c3a4', desk: '#a8693f', road: '#3b2f4c', rail: '#1fa58c', trim: '#ffe3b0', glow: 0.55, window: '#ffb574', from: [150, 62, 40] },
  night: { sky: '#0d1430', sun: '#8fb0ff', power: 1.15, fill: 0.3, wall: '#1b2547', desk: '#6d4a3a', road: '#141b33', rail: '#7a55f0', trim: '#39e6d0', glow: 1.7, window: '#1b2b5c', from: [-70, 110, 50] },
};
const v3 = (a) => new THREE.Vector3(...a);

function paper(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** A ribbon that follows the road. The profile is a list of [across, up] points. */
function ribbon(road, profile, { from = 0, to = road.slices.length, closed = true, tile = 16, skip = true } = {}) {
  const { slices, pitch } = road;
  const [points, uvs, faces] = [[], [], []];
  const across = [0];
  for (let index = 1; index < profile.length; index++) across.push(across[index - 1] + Math.hypot(profile[index][0] - profile[index - 1][0], profile[index][1] - profile[index - 1][1]));
  const count = to - from + 1;
  for (let step = 0; step < count; step++) {
    const slice = slices[((from + step) % slices.length + slices.length) % slices.length];
    profile.forEach(([d, h], index) => {
      points.push(...slice.at.map((value, axis) => value + slice.r[axis] * d + slice.n[axis] * h));
      uvs.push(across[index] / across.at(-1), (from + step) * pitch / tile);
    });
    if (step === count - 1 || (skip && slice.gap)) continue;
    for (let index = 0; index < profile.length - 1; index++) {
      const a = step * profile.length + index;
      faces.push(a, a + 1, a + profile.length, a + 1, a + profile.length + 1, a + profile.length);
    }
  }
  if (closed && !faces.length) return null;
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

let body = null;
/** The low, long toy car: a body cut from one side profile, with everything else added to it. */
function carBody() {
  if (body) return body;
  const side = new THREE.Shape();
  side.moveTo(-2.2, 0.26); side.lineTo(2.24, 0.24);
  side.quadraticCurveTo(2.36, 0.4, 2.02, 0.55); side.quadraticCurveTo(1.3, 0.72, 0.72, 0.84);
  side.quadraticCurveTo(0.05, 1.12, -0.82, 1.04); side.lineTo(-1.98, 0.84); side.lineTo(-2.2, 0.52);
  side.closePath();
  const cut = (depth, bevel) => new THREE.ExtrudeGeometry(side, { depth, bevelEnabled: bevel, bevelThickness: 0.16, bevelSize: 0.08, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
  const arch = new THREE.SphereGeometry(0.6, 16, 10);
  const [dark, paint, stripe] = ['#14171d', '#ffffff', '#808080'];
  const pieces = [[cut(1.56, true), [1, 1, 1], [0, 0, 0], paint]];
  for (const x of [-0.88, 0.88]) pieces.push([arch, [0.55, 0.62, 1.32], [x, 0.54, 1.28], paint], [arch, [0.6, 0.7, 1.4], [x, 0.58, -1.24], paint], ['box', [0.26, 0.11, 0.18], [x * 1.05, 0.88, 0.42], paint]);
  const trim = [[cut(0.4, false), [1.01, 1.03, 1.008], [0, -0.005, 0], stripe]];
  for (const x of [-1.08, 1.08]) trim.push(['box', [0.07, 0.3, 0.62], [x, 1.2, -1.96], stripe]);
  const solid = [['box', [2.02, 0.12, 4.5], [0, 0.24, 0.02], dark], ['box', [2.14, 0.08, 0.5], [0, 1.22, -1.96], dark, [0.14, 0, 0]], ['box', [0.56, 0.08, 0.6], [0, 0.71, 1.3], dark, [0.2, 0, 0]], ['box', [0.8, 0.2, 0.9], [0, 0.86, -1.3], '#c4ccd6']];
  for (const x of [-0.64, 0.64]) solid.push(['box', [0.08, 0.44, 0.32], [x, 1, -1.88], dark], ['tube', [0.12, 0.12, 0.3, 10], [x * 0.55, 0.36, -2.22], '#c4ccd6', [Math.PI / 2, 0, 0]]);
  for (let vent = 0; vent < 4; vent++) solid.push(['box', [0.92, 0.04, 0.12], [0, 1 - vent * 0.04, -0.98 - vent * 0.24], dark, [-0.2, 0, 0]]);
  const wheel = (radius) => model([['tube', [radius, radius, 0.38, 20], [0, 0, 0], '#16181d', [0, 0, Math.PI / 2]], ...[0, 1, 2].map((spoke) => ['box', [0.4, radius * 1.2, 0.1], [0, 0, 0], '#e3e9f0', [spoke / 3 * Math.PI, 0, 0]]), ['tube', [0.12, 0.12, 0.42, 10], [0, 0, 0], '#ffd34d', [0, 0, Math.PI / 2]]]);
  body = { paint: model(pieces), trim: model(trim), solid: model(solid), wheel: wheel(0.41), lamps: model([['box', [0.42, 0.09, 0.1], [-0.64, 0.55, 2.16], '#fff'], ['box', [0.42, 0.09, 0.1], [0.64, 0.55, 2.16], '#fff']]), tail: model([['box', [1.78, 0.12, 0.1], [0, 0.68, -2.2], '#fff']]), glass: new THREE.SphereGeometry(0.84, 22, 14).scale(0.8, 0.54, 1.5).translate(0, 0.86, -0.14) };
  return body;
}

export function createView(canvas) {
  const stage = createStage(canvas);
  const { scene, camera, renderer, small } = stage;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const maker = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = maker.fromScene(room, 0.04).texture;
  maker.dispose();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 20, far: 330 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.06;
  const lamp = new THREE.PointLight('#ffd9a0', 0, 170, 1.6);
  lamp.position.set(-86, 52, -36);
  const monitorGlow = new THREE.PointLight('#7fb2ff', 0, 130, 1.4);
  monitorGlow.position.set(0, 36, -28);
  scene.add(sun, sun.target, lamp, monitorGlow);

  const solid = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, ...more });
  const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const put = (shape, material, [x, y, z] = [0, 0, 0], turn) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, z);
    if (turn) mesh.rotation.set(...turn);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // The room and the desk.
  const wood = paper(1024, 512, (context, w, h) => {
    const random = seeded(11);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, w, h);
    for (let line = 0; line < 420; line++) {
      const y = random() * h;
      context.strokeStyle = `rgb(${90 + random() * 60} ${50 + random() * 30} 20 / ${0.03 + random() * 0.09})`;
      context.lineWidth = 0.6 + random() * 2.6;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) context.lineTo(x, y + Math.sin(x * 0.006 + line) * 5 * random());
      context.stroke();
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(2, 2);
  const top = solid('#fff', { map: wood, roughness: 0.46 });
  put(new RoundedBoxGeometry(desk.width, 5, desk.depth, 4, 2), top, [0, -2.5, 0]);
  const wall = new THREE.MeshStandardMaterial({ roughness: 1 });
  put(new THREE.PlaneGeometry(900, 420), wall, [0, 90, -112]).castShadow = false;
  const floor = put(new THREE.PlaneGeometry(1200, 900), solid('#4a4038', { roughness: 1 }), [0, -120, 100], [-Math.PI / 2, 0, 0]);
  floor.castShadow = false;
  const pane = new THREE.MeshBasicMaterial({ toneMapped: false });
  for (const x of [-190, 190]) {
    put(new THREE.PlaneGeometry(112, 150), pane, [x, 92, -111]).castShadow = false;
    put(model([['box', [120, 5, 4], [0, 77, 0], '#f7f3e8'], ['box', [120, 5, 4], [0, -77, 0], '#f7f3e8'], ['box', [5, 158, 4], [-58, 0, 0], '#f7f3e8'], ['box', [5, 158, 4], [58, 0, 0], '#f7f3e8'], ['box', [3, 154, 3], [0, 0, 0], '#f7f3e8'], ['box', [116, 3, 3], [0, 12, 0], '#f7f3e8']]), painted, [x, 92, -109]).castShadow = false;
  }

  // The things on it.
  const screen = document.createElement('canvas');
  screen.width = 1024;
  screen.height = 576;
  const board = new THREE.CanvasTexture(screen);
  board.colorSpace = THREE.SRGBColorSpace;
  const [mx, mz] = props.monitor;
  put(new RoundedBoxGeometry(100, 58, 3.4, 4, 1.4), solid('#20242c', { metalness: 0.5, roughness: 0.35 }), [mx, 46, mz - 2]);
  const face = put(new THREE.PlaneGeometry(95, 53.4), new THREE.MeshBasicMaterial({ map: board, toneMapped: false }), [mx, 46.4, mz - 0.2]);
  face.castShadow = face.receiveShadow = false;
  put(model([['box', [8, 20, 3], [0, 9, -3], '#b9c0ca'], ['box', [29, 1.2, 14], [0, 0.6, 0], '#b9c0ca']]), solid('#fff', { vertexColors: true, metalness: 0.7, roughness: 0.3 }), [mx, 0, mz]);

  const [kx, kz, kw, kd] = props.keyboard;
  put(new RoundedBoxGeometry(kw, 2, kd, 4, 0.9), solid('#e9edf2', { roughness: 0.4 }), [kx, 1, kz]);
  const rows = [[14, 0], [14, 0.4], [13, 0.9], [12, 1.4]];
  const keys = [];
  rows.forEach(([count], row) => { const pitch = (kw - 3) / count; for (let key = 0; key < count; key++) keys.push([kx - kw / 2 + 1.5 + pitch * (key + 0.5), kz - kd / 2 + 2.6 + row * 3.2, pitch - 0.5]); });
  for (const [x, w] of [[-22, 6], [-14.5, 6], [0, 20], [14.5, 6], [22, 6]]) keys.push([kx + x, kz - kd / 2 + 2.6 + 4 * 3.2, w]);
  const caps = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.16), solid('#fff', { roughness: 0.5 }), keys.length);
  const spot = new THREE.Object3D();
  const shade = new THREE.Color();
  keys.forEach(([x, z, w], index) => { spot.position.set(x, 2.5, z); spot.scale.set(w, 1.5, 2.7); spot.updateMatrix(); caps.setMatrixAt(index, spot.matrix); caps.setColorAt(index, shade.set(index === 0 ? '#ff6a3a' : index === keys.length - 1 ? '#3f9be0' : index % 13 === 5 ? '#c9d5e2' : '#fdfdfb')); });
  caps.castShadow = caps.receiveShadow = true;
  scene.add(caps);

  const [px, pz, pw, pd] = props.pad;
  put(new RoundedBoxGeometry(pw, 0.4, pd, 3, 0.19), solid('#33415e', { roughness: 0.95 }), [px, 0.2, pz]);
  put(new THREE.SphereGeometry(1, 28, 18).scale(4.1, 3.4, 6.6), solid('#f4f6f8', { roughness: 0.28 }), [px + 8, 0.4, pz + 6], [0, 0.3, 0]);
  const [ix, iz, iw, id, ih] = props.mini;
  put(new RoundedBoxGeometry(iw, ih, id, 6, 2.6), solid('#d5dae0', { metalness: 0.75, roughness: 0.32 }), [ix, ih / 2, iz]);
  const [ux, uz] = props.mug;
  put(new THREE.LatheGeometry([[0, 0], [4.6, 0], [5.2, 0.6], [5.6, 12], [5.3, 12.4], [5, 12], [4.8, 1.4], [0, 1.2]].map(([x, y]) => new THREE.Vector2(x, y)), 36), solid('#ff6a3a', { roughness: 0.3, side: THREE.DoubleSide }), [ux, 0, uz]);
  put(new THREE.TorusGeometry(3.2, 0.85, 12, 26, Math.PI), solid('#ff6a3a', { roughness: 0.3 }), [ux + 5.2, 6.6, uz], [0, 0, -Math.PI / 2]);
  put(new THREE.CircleGeometry(5.1, 30), solid('#3c2113', { roughness: 0.15 }), [ux, 10.7, uz], [-Math.PI / 2, 0, 0]);
  const [bx, bz] = props.books;
  [['#2f5f8a', 30, 18, 3.6, 0], ['#d8a53a', 27, 17, 2.8, 0.06], ['#8f3a4a', 28, 16.5, 3.4, -0.05]].reduce((y, [color, w, d, h, turn]) => {
    put(model([['box', [w, 0.4, d], [0, h - 0.2, 0], color], ['box', [w, 0.4, d], [0, 0.2, 0], color], ['box', [w, h, 0.5], [0, h / 2, d / 2 - 0.2], color], ['box', [w - 1, h - 0.8, d - 1.2], [0, h / 2, -0.3], '#f4ecd8']]), painted, [bx, y, bz], [0, turn, 0]);
    return y + h;
  }, 0);
  const [fx, fz] = props.plant;
  const leaves = [['tube', [6, 4.4, 9, 20], [0, 4.5, 0], '#efe7da'], ['tube', [5.4, 5.4, 0.4, 20], [0, 8.9, 0], '#4a3526']];
  for (let leaf = 0; leaf < 16; leaf++) { const angle = leaf * 2.4; const lean = 0.25 + (leaf % 4) * 0.24; leaves.push([new THREE.SphereGeometry(1, 8, 6), [1.6, 7.4 - (leaf % 3), 0.35], [Math.cos(angle) * lean * 7, 14 + (leaf % 5) * 1.2, Math.sin(angle) * lean * 7], ['#3f8a58', '#5aa568', '#2f7450'][leaf % 3], [0, -angle + Math.PI / 2, 0]]); }
  put(model(leaves), painted, [fx, 0, fz]);
  const [nx, nz, nw, nd] = props.notebook;
  const lines = paper(256, 320, (context, w, h) => { context.fillStyle = '#fffdf5'; context.fillRect(0, 0, w, h); context.strokeStyle = '#b8cde0'; for (let y = 30; y < h; y += 17) { context.beginPath(); context.moveTo(16, y); context.lineTo(w - 16, y); context.stroke(); } context.strokeStyle = '#24405f'; context.lineWidth = 3; context.beginPath(); context.ellipse(120, 150, 74, 46, -0.3, 0, 7); context.moveTo(196, 130); context.lineTo(222, 112); context.stroke(); context.font = 'italic 26px Georgia, serif'; context.fillStyle = '#24405f'; context.fillText('faster here', 62, 240); });
  put(new RoundedBoxGeometry(nw, 1.3, nd, 3, 0.4), solid('#2f4a6b'), [nx, 0.65, nz], [0, 0.05, 0]);
  put(new THREE.PlaneGeometry(nw - 2, nd - 2), solid('#fff', { map: lines, roughness: 1 }), [nx, 1.34, nz], [-Math.PI / 2, 0, 0.05]).castShadow = false;
  put(model([['tube', [0.55, 0.55, 17, 10], [0, 0, 0], '#1b2a44', [0, 0, Math.PI / 2]], ['cone', [0.55, 1.8, 10], [9.3, 0, 0], '#ffd34d', [0, 0, -Math.PI / 2]]]), painted, [nx + 1, 2, nz + 6], [0, 0.7, 0]);
  put(model([['tube', [8, 9, 1.8, 24], [0, 0.9, 0], '#2a3040'], ['box', [1.4, 44, 1.4], [0, 22, 0], '#2a3040'], ['box', [24, 1.4, 1.4], [10, 44, 0], '#2a3040'], ['cone', [7.5, 10, 20], [22, 42, 0], '#ff6a3a']]), painted, [-106, 0, -50]);

  // Each track is laid fresh on the same desk.
  let laid = null;
  let mood = moods.day;
  const roadPaint = paper(256, 256, (context, w, h) => {
    context.fillStyle = '#fff'; context.fillRect(0, 0, w, h);
    const random = seeded(5);
    for (let speck = 0; speck < 900; speck++) { context.fillStyle = `rgb(0 0 0 / ${random() * 0.08})`; context.fillRect(random() * w, random() * h, 2, 2); }
    context.fillStyle = '#ffffff'; context.globalCompositeOperation = 'multiply'; context.fillStyle = '#d6dbe4'; context.fillRect(0, 0, w, h);
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#fff'; context.fillRect(10, 0, 5, h); context.fillRect(w - 15, 0, 5, h);
  });
  roadPaint.wrapS = roadPaint.wrapT = THREE.RepeatWrapping;
  const dashes = paper(32, 128, (context) => { context.clearRect(0, 0, 32, 128); context.fillStyle = '#fff'; context.fillRect(0, 0, 32, 58); });
  dashes.wrapS = dashes.wrapT = THREE.RepeatWrapping;
  const arrows = paper(128, 128, (context) => { context.fillStyle = '#ff8b3a'; context.fillRect(0, 0, 128, 128); context.fillStyle = '#fff6d6'; for (const y of [0, 64]) { context.beginPath(); context.moveTo(8, y + 60); context.lineTo(64, y + 14); context.lineTo(120, y + 60); context.lineTo(120, y + 38); context.lineTo(64, y - 8); context.lineTo(8, y + 38); context.fill(); } });
  arrows.wrapS = arrows.wrapT = THREE.RepeatWrapping;
  const checks = paper(128, 32, (context) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { context.fillStyle = (x + y) % 2 ? '#111827' : '#fff'; context.fillRect(x * 16, y * 16, 16, 16); } });

  function lay(road) {
    if (laid) { scene.remove(laid); laid.traverse((node) => { node.geometry?.dispose(); if (node.material && !node.material.keep) node.material.dispose(); }); }
    laid = new THREE.Group();
    mood = moods[road.plan.light];
    scene.background = new THREE.Color(mood.wall);
    scene.environmentIntensity = mood.fill;
    wall.color.set(mood.wall);
    pane.color.set(mood.window);
    top.color.set(mood.desk);
    sun.color.set(mood.sun);
    sun.intensity = mood.power;
    lamp.intensity = road.plan.light === 'day' ? 0 : road.plan.light === 'evening' ? 900 : 5200;
    monitorGlow.intensity = road.plan.light === 'night' ? 2600 : 0;

    const w = road.width / 2;
    const add = (shape, material, casts = true) => { const mesh = new THREE.Mesh(shape, material); mesh.castShadow = casts; mesh.receiveShadow = true; laid.add(mesh); return mesh; };
    add(ribbon(road, [[-w, 0], [w, 0]]), new THREE.MeshStandardMaterial({ color: mood.road, map: roadPaint, roughness: 0.55, side: THREE.DoubleSide }));
    const rail = new THREE.MeshStandardMaterial({ color: mood.rail, roughness: 0.35, side: THREE.DoubleSide, emissive: mood.rail, emissiveIntensity: mood.glow * 0.35 });
    const trim = new THREE.MeshStandardMaterial({ color: mood.trim, roughness: 0.4, side: THREE.DoubleSide, emissive: mood.trim, emissiveIntensity: mood.glow });
    add(ribbon(road, [[w - 0.02, -0.02], [w + 0.12, 0.95], [w + 0.75, 0.95], [w + 0.75, -0.55], [-w - 0.75, -0.55], [-w - 0.75, 0.95], [-w - 0.12, 0.95], [-w + 0.02, -0.02]]), rail);
    for (const at of [w + 0.43, -w - 0.43]) add(ribbon(road, [[at - 0.18, 0.99], [at + 0.18, 0.99]]), trim, false);
    add(ribbon(road, [[-0.13, 0.03], [0.13, 0.03]], { tile: 7 }), new THREE.MeshBasicMaterial({ map: dashes, color: mood.trim, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }), false);
    for (const pad of road.pads) {
      const from = Math.round((pad.s - 3) / road.pitch);
      add(ribbon(road, [[pad.d - 2.1, 0.06], [pad.d + 2.1, 0.06]], { from, to: from + Math.round(6 / road.pitch), tile: 4 }), new THREE.MeshBasicMaterial({ map: arrows, side: THREE.DoubleSide, toneMapped: false }), false);
    }
    const line = Math.round(road.start / road.pitch);
    const stripe = ribbon(road, [[-w, 0.05], [w, 0.05]], { from: line, to: line + 3, tile: 3 * road.pitch });
    add(stripe, new THREE.MeshStandardMaterial({ map: checks, side: THREE.DoubleSide }), false);

    // Clear legs hold up anything that leaves the desk, unless another piece of road runs below.
    const legs = [];
    road.slices.forEach((slice, index) => {
      if (index % 16 || slice.loop || slice.gap || slice.at[1] < 1.7) return;
      if (road.slices.some((other) => other !== slice && other.at[1] < slice.at[1] - 3 && Math.hypot(other.at[0] - slice.at[0], other.at[2] - slice.at[2]) < 11)) return;
      for (const side of [-1, 1]) { const [x, y, z] = slice.at.map((value, axis) => value + slice.r[axis] * side * (w - 0.6)); legs.push(['tube', [0.42, 0.62, y, 10], [x, y / 2 - 0.4, z], '#ffffff']); }
    });
    if (legs.length) add(model(legs), new THREE.MeshPhysicalMaterial({ color: '#d8ecff', transparent: true, opacity: 0.5, roughness: 0.1 }));

    const gate = road.sample(road.start + 1);
    const arch = add(model([['box', [0.9, 10, 0.9], [w + 1.5, 4.6, 0], '#1b2a44'], ['box', [0.9, 10, 0.9], [-w - 1.5, 4.6, 0], '#1b2a44'], ['box', [road.width + 4, 2.6, 1.1], [0, 9.6, 0], mood.rail]]), painted);
    arch.material.keep = true;
    arch.position.set(...gate.at);
    arch.rotation.y = Math.atan2(gate.t[0], gate.t[2]);
    const sign = paper(512, 96, (context) => { context.fillStyle = '#fff6e0'; context.textAlign = 'center'; context.font = '700 62px "Patch Display", sans-serif'; context.fillText('Desk Circuit', 256, 68); });
    const label = add(new THREE.PlaneGeometry(road.width + 3, 2.4), new THREE.MeshBasicMaterial({ map: sign, transparent: true }), false);
    label.position.copy(arch.position).add(new THREE.Vector3(0, 9.6, 0)).addScaledVector(v3(gate.t), -0.6);
    label.rotation.y = arch.rotation.y + Math.PI;
    scene.add(laid);
  }

  const glass = new THREE.MeshPhysicalMaterial({ color: '#0a1424', roughness: 0.05, clearcoat: 1 });
  const lampLight = new THREE.MeshBasicMaterial({ color: '#f2fbff', toneMapped: false });
  const tailLight = new THREE.MeshBasicMaterial({ color: '#ff3a2a', toneMapped: false });
  function car({ body: color, stripe }, ghost = false) {
    const parts = carBody();
    const root = new THREE.Group();
    const haunt = new THREE.MeshBasicMaterial({ color: '#dff3ff', transparent: true, opacity: 0.28, depthWrite: false });
    const add = (shape, material) => { const mesh = new THREE.Mesh(shape, ghost ? haunt : material); mesh.castShadow = !ghost; root.add(mesh); return mesh; };
    add(parts.paint, new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }));
    add(parts.trim, new THREE.MeshPhysicalMaterial({ color: stripe, roughness: 0.25, clearcoat: 1 }));
    add(parts.solid, painted); add(parts.glass, glass); add(parts.lamps, lampLight); add(parts.tail, tailLight);
    const wheels = [[-0.98, 1.28], [0.98, 1.28], [-1.02, -1.24], [1.02, -1.24]].map(([x, z]) => { const wheel = add(parts.wheel, painted); wheel.position.set(x, 0.42, z); wheel.rotation.order = 'YXZ'; return wheel; });
    const flames = [-0.35, 0.35].map((x) => { const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 2.2, 10).rotateX(-Math.PI / 2).translate(x, 0.36, -3.3), new THREE.MeshBasicMaterial({ color: '#6fe3ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); flame.visible = false; root.add(flame); return flame; });
    scene.add(root);
    root.visible = false;
    return { root, wheels, flames, roll: 0 };
  }
  const garage = liveries.map((livery) => car(livery));
  const phantom = car(liveries[0], true);
  const beam = new THREE.SpotLight('#dcefff', 0, 60, 0.55, 0.7, 1.2);
  beam.position.set(0, 1.2, 1.8);
  beam.target.position.set(0, 0, 18);
  garage[0].root.add(beam, beam.target);

  const sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), 260);
  sparks.frustumCulled = false;
  sparks.instanceMatrix.array.fill(0);
  sparks.setColorAt(0, shade);
  scene.add(sparks);
  const crumbs = [];
  let next = 0;
  function spark(at, color, push, size, life = 0.4) {
    const slot = next++ % 260;
    crumbs[slot] = { at: at.clone(), push, life, size };
    sparks.setColorAt(slot, shade.set(color));
    sparks.instanceColor.needsUpdate = true;
  }

  const basis = new THREE.Matrix4();
  const [side, up, ahead] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Puts a car on the road, square to it even upside down in the loop. */
  function seat(model3d, road, { s, d, nose, lift = 0, drift = 0, spin = 0, steer = 0 }) {
    const here = road.sample(s);
    up.set(...here.n).normalize();
    ahead.set(...here.t).multiplyScalar(Math.cos(nose)).addScaledVector(v3(here.r), Math.sin(nose)).normalize();
    side.crossVectors(up, ahead).normalize();
    ahead.crossVectors(side, up);
    model3d.root.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, ahead));
    model3d.root.position.set(...here.at).addScaledVector(v3(here.r), d).addScaledVector(up, 0.02 + lift);
    model3d.root.rotateY(-drift * 0.22);
    model3d.root.rotateZ(steer * 0.05);
    if (spin) model3d.root.rotateX(spin);
    return here;
  }

  const [eye, look, tilt] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
  let fresh = true;
  function chase(road, car, dt, wide) {
    const me = garage[0].root;
    const here = road.sample(car.s + 1);
    const n = v3(here.n);
    // The camera follows the road more than the nose, so drifts swing the car and not the world.
    ahead.set(...here.t).multiplyScalar(Math.cos(car.way * 0.55)).addScaledVector(v3(here.r), Math.sin(car.way * 0.55)).normalize();
    const pace = car.v / 45;
    const back = 8 + pace * 2.2 + wide;
    const goal = me.position.clone().addScaledVector(ahead, -back).addScaledVector(n, 3.9 + wide * 0.3);
    const aim = me.position.clone().addScaledVector(ahead, 9).addScaledVector(n, 1.5);
    if (car.fell > 0) goal.y = Math.max(goal.y, 9);
    // Inside the loop a straight line back would leave the track, so the camera drives it too.
    const inLoop = [-9, -3, 3].some((away) => road.sample(car.s + away).loop);
    if (inLoop) {
      const behind = road.sample(car.s - 6.2);
      goal.set(...behind.at).addScaledVector(v3(behind.r), car.d * 0.8).addScaledVector(v3(behind.n), 3.1);
      aim.copy(me.position).addScaledVector(ahead, 2.5).addScaledVector(n, 1.1);
    }
    const ease = fresh ? 1 : 1 - Math.exp(-dt * (inLoop ? 22 : 9));
    eye.lerp(goal, ease); look.lerp(aim, fresh ? 1 : 1 - Math.exp(-dt * 14)); tilt.lerp(n, fresh ? 1 : 1 - Math.exp(-dt * 7)).normalize();
    fresh = false;
    camera.position.copy(eye);
    camera.up.copy(tilt);
    camera.lookAt(look);
    const zoom = 60 + pace * 16 + (car.boost > 0 ? 7 : 0);
    camera.fov += (zoom - camera.fov) * (1 - Math.exp(-dt * 5));
    camera.updateProjectionMatrix();
  }

  /** The monitor on the desk shows the standings while you race past it. */
  function writeBoard(race) {
    const context = screen.getContext('2d');
    const paint = context.createLinearGradient(0, 0, 0, 576);
    [['#17386b', 0], ['#3f7fc0', 0.55], ['#f3c79f', 1]].forEach(([color, stop]) => paint.addColorStop(stop, color));
    context.fillStyle = paint;
    context.fillRect(0, 0, 1024, 576);
    context.fillStyle = '#fff';
    context.textAlign = 'left';
    context.font = '700 84px "Patch Display", sans-serif';
    context.fillText(race.road.plan.name, 60, 124);
    context.font = '700 52px "Patch Body", sans-serif';
    for (const car of race.cars) { const y = 226 + (car.place - 1) * 82; context.fillStyle = car.index ? '#ffffff24' : '#ffffff4d'; context.beginPath(); context.roundRect(60, y - 54, 904, 70, 18); context.fill(); context.fillStyle = liveries[car.index].body; context.beginPath(); context.arc(104, y - 19, 19, 0, 7); context.fill(); context.fillStyle = '#fff'; context.fillText(`${car.place}  ${car.name}`, 146, y); }
    board.needsUpdate = true;
  }

  return {
    stage, lay, writeBoard,
    scrape(side) {
      const { root } = garage[0];
      for (let count = 0; count < 9; count++) spark(new THREE.Vector3(side * 1.15, 0.5, Math.random() * 2 - 1).applyQuaternion(root.quaternion).add(root.position), '#ffcf5a', new THREE.Vector3((Math.random() - 0.5) * 9, 3 + Math.random() * 5, (Math.random() - 0.5) * 9), 0.1);
    },
    begin(race) {
      fresh = true;
      crumbs.length = 0;
      garage.forEach((model3d, index) => { model3d.root.visible = index < race.cars.length; });
      beam.intensity = race.road.plan.light === 'night' ? 900 : 0;
      writeBoard(race);
    },
    draw(race, dt, orbit) {
      const { road, cars } = race;
      cars.forEach((car, index) => {
        const model3d = garage[index];
        const here = seat(model3d, road, car);
        model3d.roll += car.v * dt / 0.42;
        model3d.wheels.forEach((wheel, corner) => { wheel.rotation.x = model3d.roll; wheel.rotation.y = corner < 2 ? -car.steer * 0.36 : 0; });
        model3d.flames.forEach((flame) => { flame.visible = car.boost > 0; const size = 0.7 + Math.random() * 0.6; flame.scale.set(size, size, size); });
        if (car.drift && !here.gap) for (const x of [-1, 1]) if (Math.random() < 0.7) {
          const at = new THREE.Vector3(x, 0.15, -1.5).applyMatrix4(model3d.root.matrix.compose(model3d.root.position, model3d.root.quaternion, model3d.root.scale));
          spark(at, ['#ffffff', '#5db8ff', '#ffb02e', '#ff4fa0'][Math.floor(car.charge)], new THREE.Vector3((Math.random() - 0.5) * 7, 3 + Math.random() * 4, (Math.random() - 0.5) * 7), 0.09 + Math.random() * 0.1);
        }
      });
      const shadow = race.shade();
      phantom.root.visible = Boolean(shadow);
      if (shadow) seat(phantom, road, shadow);

      for (let slot = 0; slot < crumbs.length; slot++) {
        const crumb = crumbs[slot];
        if (!crumb || crumb.life < -0.1) continue;
        crumb.life -= dt;
        crumb.push.y -= 20 * dt;
        crumb.at.addScaledVector(crumb.push, dt);
        spot.position.copy(crumb.at);
        spot.rotation.set(crumb.at.x, crumb.at.y, 0);
        spot.scale.setScalar(Math.max(0, Math.min(1, crumb.life * 5)) * crumb.size);
        spot.updateMatrix();
        sparks.setMatrixAt(slot, spot.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;

      if (orbit !== undefined) {
        camera.up.set(0, 1, 0);
        camera.position.set(Math.sin(orbit) * 128, 74, 62 + Math.cos(orbit) * 62);
        camera.lookAt(0, 4, 2);
        if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
        fresh = true;
      } else chase(road, cars[0], dt, camera.aspect < 0.8 ? 3 : 0);
      sun.target.position.copy(cars[0] && orbit === undefined ? garage[0].root.position : look.set(0, 0, 0));
      sun.position.copy(sun.target.position).add(v3(mood.from));
      stage.render(dt);
    },
    pitch: (value) => mix(62, 176, value),
    dispose() { stage.dispose(); room.dispose(); scene.environment?.dispose(); board.dispose(); wood.dispose(); body = null; },
  };
}
