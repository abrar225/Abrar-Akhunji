import * as THREE from 'three';
import { cloudPath } from '../../patchbay/skyContent';
import { createStage, model } from '../kit/stage3d';
import { mix, seeded } from '../kit/loop';
import { cell, span } from './land';

const up = new THREE.Vector3(0, 1, 0);
const haze = '#cfdfe8';
const guns = {
  dropper: model([['box', [0.34, 0.1, 0.08], [0.16, 0.03, 0], '#24324a'], ['box', [0.09, 0.18, 0.07], [0.02, -0.08, 0], '#ff7a45'], ['ball', [0.075], [0.08, 0.13, 0], '#ffd34d']]),
  sprayer: model([['box', [0.62, 0.13, 0.11], [0.22, 0.03, 0], '#2f8fd0'], ['box', [0.24, 0.07, 0.07], [0.62, 0.04, 0], '#1b2a44'], ['tube', [0.09, 0.09, 0.26], [0.16, 0.2, 0], '#ff7a45'], ['box', [0.09, 0.22, 0.08], [0.06, -0.12, 0], '#1b2a44'], ['box', [0.2, 0.1, 0.09], [-0.16, 0, 0], '#1b2a44']]),
  scatter: model([['box', [0.42, 0.16, 0.14], [0.1, 0.02, 0], '#c0432c'], ['tube', [0.1, 0.055, 0.4], [0.5, 0.04, 0], '#ffd34d', [0, 0, -Math.PI / 2]], ['box', [0.09, 0.2, 0.08], [0.02, -0.12, 0], '#24324a'], ['box', [0.24, 0.12, 0.1], [-0.2, -0.02, 0], '#7c4a2a']]),
  longshot: model([['box', [0.6, 0.1, 0.09], [0.16, 0.02, 0], '#5a4aa8'], ['tube', [0.03, 0.03, 0.75], [0.76, 0.04, 0], '#1b2a44', [0, 0, Math.PI / 2]], ['tube', [0.05, 0.05, 0.28], [0.2, 0.15, 0], '#1b2a44', [0, 0, Math.PI / 2]], ['box', [0.09, 0.2, 0.08], [0.02, -0.11, 0], '#1b2a44'], ['box', [0.3, 0.14, 0.08], [-0.26, -0.03, 0], '#7b69d6']]),
  splash: model([['tube', [0.13, 0.13, 0.58], [0.22, 0.05, 0], '#3f9b6d', [0, 0, Math.PI / 2]], ['tube', [0.17, 0.13, 0.14], [0.55, 0.05, 0], '#ffd34d', [0, 0, -Math.PI / 2]], ['box', [0.09, 0.22, 0.08], [0.06, -0.14, 0], '#1b2a44'], ['ball', [0.12], [0.02, 0.2, 0], '#f04f78']]),
};
const pickups = {
  shield: model([['ball', [0.24, 1], [0, 0.1, 0], '#4aa8ff'], ['ball', [0.19, 1], [0.2, 0.02, 0.05], '#a9dcff'], ['ball', [0.19, 1], [-0.2, 0.02, -0.05], '#a9dcff']]),
  patch: model([['box', [0.44, 0.34, 0.26], [0, 0.05, 0], '#fffaf0'], ['box', [0.24, 0.08, 0.28], [0, 0.05, 0], '#e2402c'], ['box', [0.08, 0.24, 0.28], [0, 0.05, 0], '#e2402c']]),
};
const planeShape = (length, wing) => {
  const [nose, tail] = [[length * 0.6, 0, 0], -length * 0.4];
  const faces = [[nose, [tail, 0.12 * wing, -wing], [tail, 0, -wing * 0.16]], [nose, [tail, 0, wing * 0.16], [tail, 0.12 * wing, wing]], [nose, [tail, 0, -wing * 0.16], [tail, -wing * 0.42, 0]], [nose, [tail, -wing * 0.42, 0], [tail, 0, wing * 0.16]]];
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
  shape.computeVertexNormals();
  return shape;
};

export function createView(canvas, match, calm) {
  const { land } = match;
  const stage = createStage(canvas);
  const { scene, camera, small } = stage;
  const random = seeded(3);
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  scene.fog = new THREE.Fog(haze, 60, 330);
  scene.add(new THREE.HemisphereLight('#dff0ff', '#a8966a', 1.65));
  const sun = new THREE.DirectionalLight('#fff0d2', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 220 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying float h; void main(){ vec3 low = vec3(.812,.875,.91), mid = vec3(.62,.81,.93), top = vec3(.19,.47,.75); vec3 c = mix(low, mid, smoothstep(.0,.16,h)); gl_FragColor = vec4(mix(c, top, smoothstep(.12,.75,h)), 1.0); }`,
  }));
  scene.add(dome);
  const loader = new THREE.TextureLoader();
  for (const [index, name] of ['bank', 'tower', 'puff'].entries()) loader.load(cloudPath(name), (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    for (let copy = 0; copy < 5; copy++) {
      const angle = (index + copy * 3) / 15 * Math.PI * 2 + random() * 0.3;
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false, depthWrite: false, transparent: true, opacity: 0.92 }));
      const size = 170 + random() * 130;
      cloud.position.set(Math.cos(angle) * 480, 46 + random() * 110, Math.sin(angle) * 480);
      cloud.scale.set(size, size * map.image.height / map.image.width, 1);
      scene.add(cloud);
    }
  });

  // Ground: golden grass on the hills, sand at the waterline, bare rock where it is steep.
  const { side, field } = land;
  const ground = new THREE.PlaneGeometry(span, span, side - 1, side - 1).rotateX(-Math.PI / 2);
  const tones = new Float32Array(side * side * 3);
  const shade = new THREE.Color();
  const [sand, grass, gold, rock, path] = ['#ecd9a8', '#86ad5c', '#d3b765', '#94897c', '#d9c08e'].map((value) => new THREE.Color(value));
  for (let row = 0; row < side; row++) for (let column = 0; column < side; column++) {
    const index = row * side + column;
    const y = field[index];
    ground.attributes.position.setY(index, y);
    const [x, z] = [column * cell - span / 2, row * cell - span / 2];
    const slope = Math.max(Math.abs((field[index + 1] ?? y) - y), Math.abs((field[index + side] ?? y) - y)) / cell;
    const patchy = Math.sin(x * 0.07 + Math.sin(z * 0.05) * 2) * Math.cos(z * 0.06) * 0.5 + 0.5;
    shade.copy(grass).lerp(gold, THREE.MathUtils.clamp((y - 4) / 9 + patchy * 0.75 - 0.35, 0, 1));
    const town = Math.min(...land.houses.map((house) => Math.max(Math.abs(x - house.x) - house.w, Math.abs(z - house.z) - house.d)));
    if (town < 4.5) shade.lerp(path, 0.8 * (1 - Math.max(0, town) / 4.5));
    shade.lerp(rock, THREE.MathUtils.smoothstep(slope, 0.55, 0.95));
    shade.lerp(sand, 1 - THREE.MathUtils.smoothstep(y, 1.1, 2.3));
    shade.offsetHSL(0, 0, (random() - 0.5) * 0.035);
    tones.set([shade.r, shade.g, shade.b], index * 3);
  }
  ground.setAttribute('color', new THREE.BufferAttribute(tones, 3));
  ground.deleteAttribute('uv');
  const floor = new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  floor.receiveShadow = true;
  scene.add(floor);

  const depth = new THREE.DataTexture(Float32Array.from(field), side, side, THREE.RedFormat, THREE.FloatType);
  depth.magFilter = depth.minFilter = THREE.NearestFilter;
  depth.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.CircleGeometry(640, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, depth: { value: depth }, haze: { value: new THREE.Color().setRGB(0.812, 0.875, 0.91) } },
    vertexShader: 'varying vec3 at; varying float far; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; vec4 v = viewMatrix * w; far = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float time; uniform sampler2D depth; uniform vec3 haze; varying vec3 at; varying float far;
      float deep(vec2 p){ vec2 s = p * ${(side - 1).toFixed(1)}; vec2 i = floor(s), f = s - i; float n = ${side.toFixed(1)};
        float a = texture2D(depth, (i + .5) / n).r, b = texture2D(depth, (i + vec2(1.5,.5)) / n).r, c = texture2D(depth, (i + vec2(.5,1.5)) / n).r, d = texture2D(depth, (i + 1.5) / n).r; return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      void main(){ vec2 p = at.xz / ${span.toFixed(1)} + .5; float d = 5.0; if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0) d = clamp(.35 - deep(p), 0.0, 5.0);
        vec3 c = mix(vec3(.38,.76,.76), vec3(.10,.36,.58), smoothstep(.1, 3.6, d));
        float wave = sin(at.x * .32 + time * .9 + sin(at.z * .21) * 2.0) * sin(at.z * .37 - time * .7);
        c += smoothstep(.82, .98, wave) * .09;
        float foam = smoothstep(.55, .75, sin(d * 5.2 - time * 1.6 + wave * .8)) * (1.0 - smoothstep(.25, 1.5, d)) + (1.0 - smoothstep(.04, .17, d));
        c = mix(c, vec3(1.0), clamp(foam, 0.0, 1.0) * .8);
        gl_FragColor = vec4(mix(c, haze, smoothstep(90.0, 420.0, far)), 1.0); }`,
  }));
  sea.position.y = 0.35;
  scene.add(sea);

  // Buildings, trees and rocks are drawn in four batches.
  const spot = new THREE.Object3D();
  function batch(shape, items, place, color, casts = true) {
    const mesh = new THREE.InstancedMesh(shape, paint, items.length);
    items.forEach((item, index) => {
      spot.rotation.set(0, 0, 0);
      place(item);
      spot.updateMatrix();
      mesh.setMatrixAt(index, spot.matrix);
      mesh.setColorAt(index, shade.set(color(item)));
    });
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  const unit = model([['box', [1, 1, 1], [0, 0, 0], '#fff']]);
  batch(unit, land.solids.filter(({ kind }) => kind !== 'hidden'), ({ x0, x1, y0, y1, z0, z1 }) => { spot.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); spot.scale.set(x1 - x0, y1 - y0, z1 - z0); }, ({ color }) => color);
  const trims = land.houses.flatMap(({ x, y, z, w, d }) => [-1, 1].flatMap((face) => [[x, y + 2.5, z + face * (d + 0.2), 2.7, 0.18, 0.16], [x + face * (w + 0.18), y + 1.06, z, 0.2, 0.12, d * 0.9], [x + face * (w + 0.18), y + 2.32, z, 0.2, 0.12, d * 0.9]]).concat([[x, y + 0.03, z, w * 2, 0.08, d * 2]]));
  batch(unit, trims, ([x, y, z, a, b, c]) => { spot.position.set(x, y, z); spot.scale.set(a, b, c); }, ([, , , a]) => (a > 4 ? '#b98f63' : '#fffaf0'), false);
  const settle = ({ x, y, z, size, turn }) => { spot.position.set(x, y - 0.1, z); spot.rotation.y = turn; spot.scale.setScalar(size); };
  const [pines, cypress] = [land.trees.filter(({ tone }) => tone < 0.62), land.trees.filter(({ tone }) => tone >= 0.62)];
  const bark = ['tube', [0.16, 0.3, 2.2, 6], [0, 1, 0], '#7d5a3e'];
  batch(model([bark, ['cone', [1.9, 2.6, 7], [0, 2.9, 0], '#fff'], ['cone', [1.5, 2.3, 7], [0.05, 4.2, 0], '#fff', [0, 0.5, 0]], ['cone', [1, 2, 7], [0, 5.5, 0], '#fff', [0, 1, 0]]]), pines, settle, ({ tone }) => ['#4d8a5b', '#5c9a5c', '#3f7a57'][Math.floor(tone * 4.8)]);
  batch(model([bark, ['tube', [0.14, 0.2, 2.4, 6], [0.5, 2.8, 0], '#7d5a3e', [0, 0, -0.5]], ['ball', [1.7, 1], [1, 4.1, 0.1], '#fff'], ['ball', [1.25, 1], [-0.5, 4.3, 0.5], '#fff'], ['ball', [1.1, 1], [2.3, 3.8, -0.4], '#fff']]), cypress, (tree) => { settle(tree); spot.scale.y *= 0.92; }, ({ tone }) => (tone > 0.8 ? '#7ea35a' : '#648f52'));
  batch(model([['ball', [1, 0], [0, 0.15, 0], '#fff'], ['ball', [0.55, 0], [0.75, -0.1, 0.4], '#e8e2d8']]), land.rocks, settle, ({ tone }) => (tone > 0.5 ? '#a89d90' : '#8f8a86'));

  const { lighthouse, bridge } = land;
  const tower = new THREE.Mesh(model([
    ['tube', [2, 3, 19, 16], [0, 8.5, 0], '#f7f3e8'], ['tube', [2.52, 2.72, 3.2, 16], [0, 4.6, 0], '#d0452f'], ['tube', [2.18, 2.38, 3.2, 16], [0, 11, 0], '#d0452f'],
    ['tube', [2.9, 2.6, 0.5, 16], [0, 18.2, 0], '#24324a'], ['tube', [1.4, 1.4, 2.2, 10], [0, 19.4, 0], '#fff2b8'], ['cone', [2.1, 1.9, 12], [0, 21.4, 0], '#d0452f'], ['box', [1.5, 2.6, 0.4], [0, 1.2, 3], '#24324a'],
  ]), paint);
  tower.position.set(lighthouse.x, lighthouse.y, lighthouse.z);
  tower.castShadow = true;
  scene.add(tower);

  const red = '#c0432c';
  const legs = [];
  for (const along of [0, 130]) {
    for (const across of [-6, 6]) legs.push(['box', [2.6, 46, 2.6], [along, 18, across], red]);
    for (const y of [9, 22, 31, 40]) legs.push(['box', [1.8, 2.2, 12], [along, y, 0], red]);
  }
  legs.push(['box', [330, 1.1, 10.5], [120, 12.4, 0], '#a83a26'], ['box', [330, 0.3, 9], [120, 13.05, 0], '#5b6470']);
  const cable = (x) => (x < 0 ? 40 + x * 0.65 : x < 130 ? 40 - Math.sin(x / 130 * Math.PI) * 23 : 40 - (x - 130) * 0.26);
  for (const across of [-6, 6]) for (let x = -40; x < 280; x += 10) {
    const [from, to] = [cable(x), cable(x + 10)];
    legs.push(['box', [Math.hypot(10, to - from) + 0.2, 0.55, 0.55], [x + 5, (from + to) / 2, across], red, [0, 0, Math.atan2(to - from, 10)]]);
    if (from > 14) legs.push(['box', [0.16, from - 13, 0.16], [x, (from + 13) / 2, across], red]);
  }
  const span2 = new THREE.Mesh(model(legs), paint);
  span2.position.set(bridge.x, 0, bridge.z);
  span2.rotation.y = Math.PI / 4;
  span2.castShadow = true;
  scene.add(span2);

  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { time: { value: 0 }, size: { value: 100 } },
    vertexShader: 'varying vec3 on; void main(){ on = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 on; uniform float time, size; float r(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(r(i), r(i + vec2(1,0)), f.x), mix(r(i + vec2(0,1)), r(i + 1.0), f.x), f.y); }
      void main(){ vec2 at = vec2(atan(on.z, on.x) * size, on.y * 70.0); float a = n(at * .12 + vec2(time * .5, 0.0)) * .6 + n(at * .3 - vec2(time * .4, time * .3)) * .4; float top = 1.0 - smoothstep(16.0, 66.0, at.y + a * 26.0);
        gl_FragColor = vec4(mix(vec3(.66,.6,.86), vec3(.97,.96,1.0), a), top * (.42 + a * .5)); }`,
  }));
  scene.add(wall);

  // Everyone on the island, built from seven moving parts.
  const skin = ['#f1c9a5', '#c98f65', '#8d5a3b', '#e6b48c'];
  function person(fighter) {
    const own = !fighter.bot || fighter.index === 0;
    const root = new THREE.Group();
    const coat = own ? '#1c2028' : fighter.color;
    const tone = own ? '#c98f65' : skin[fighter.index % 4];
    const legs = own ? '#a9c4e0' : ['#34425c', '#5a4a3c', '#3d4a44', '#6a6f7c'][fighter.index % 4];
    const add = (pieces, x, y, z) => { const mesh = new THREE.Mesh(model(pieces), paint); mesh.position.set(x, y, z); mesh.castShadow = true; root.add(mesh); return mesh; };
    const body = add([
      ['box', [0.34, 0.62, 0.52], [0, 0.34, 0], coat], ['box', [0.03, 0.5, 0.2], [0.17, 0.34, 0], own ? '#2f6fc0' : '#fffaf0'],
      ...(own ? [['box', [0.36, 0.42, 0.55], [-0.03, -0.12, 0], coat], ['box', [0.37, 0.09, 0.62], [0, 0.36, 0], '#8a5a34', [0.85, 0, 0]], ['box', [0.3, 0.3, 0.12], [-0.06, 0.02, -0.33], '#a56c3d']] : [['box', [0.18, 0.44, 0.38], [-0.25, 0.38, 0], '#24324a']]), ['box', [0.2, 0.12, 0.2], [0, 0.68, 0], tone],
    ], 0, 0.82, 0);
    const head = add([
      ['box', [0.32, 0.34, 0.32], [0, 0.17, 0], tone], ['box', [0.36, 0.13, 0.36], [-0.01, 0.35, 0], own ? '#15181f' : '#2b1d16'], ['box', [0.1, 0.24, 0.35], [-0.14, 0.2, 0], '#2b1d16'],
      own || fighter.index % 3 === 0 ? ['box', [0.2, 0.05, 0.32], [0.24, 0.31, 0], own ? '#15181f' : coat] : ['box', [0.12, 0.09, 0.3], [0.08, 0.43, 0], '#2b1d16'],
      ['box', [0.03, 0.06, 0.05], [0.165, 0.2, 0.08], '#10151f'], ['box', [0.03, 0.06, 0.05], [0.165, 0.2, -0.08], '#10151f'],
    ], 0, 1.53, 0);
    const limb = (z, length, pieces, y) => add(pieces, 0, y, z);
    const leg = (z) => limb(z, 0.8, [['box', [0.21, 0.74, 0.21], [0, -0.38, 0], legs], ['box', [0.34, 0.13, 0.22], [0.05, -0.78, 0], own ? '#f7f3e8' : '#24324a']], 0.85);
    const arm = (z) => limb(z, 0.6, [['box', [0.17, 0.46, 0.17], [0, -0.2, 0], coat], ['box', [0.14, 0.15, 0.14], [0, -0.49, 0], tone]], 1.4);
    const parts = { root, body, head, near: leg(0.14), far: leg(-0.14), right: arm(0.33), left: arm(-0.33) };
    parts.gun = new THREE.Mesh(guns.dropper, paint);
    parts.gun.castShadow = true;
    root.add(parts.gun);
    parts.sail = new THREE.Mesh(planeShape(3, 1.9), new THREE.MeshLambertMaterial({ color: own ? '#fff' : fighter.color, side: THREE.DoubleSide, flatShading: true }));
    parts.sail.position.y = 2.75;
    root.add(parts.sail);
    scene.add(root);
    return parts;
  }
  const people = match.fighters.map(person);
  const ferry = new THREE.Mesh(planeShape(30, 13), new THREE.MeshLambertMaterial({ color: '#fff', side: THREE.DoubleSide, flatShading: true }));
  scene.add(ferry);

  const shots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.085, 1), new THREE.MeshBasicMaterial(), 260);
  const bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), 320);
  const blob = new THREE.Shape();
  for (let point = 0; point <= 26; point++) { const angle = point / 26 * Math.PI * 2; const reach = 0.72 + 0.28 * Math.sin(point * 2.9) + 0.12 * Math.sin(point * 5.3 + 1); blob[point ? 'lineTo' : 'moveTo'](Math.cos(angle) * reach, Math.sin(angle) * reach); }
  const marks = new THREE.InstancedMesh(new THREE.ShapeGeometry(blob), new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide }), 420);
  for (const mesh of [shots, bits, marks]) { mesh.frustumCulled = false; mesh.count = mesh === shots ? 0 : mesh.instanceMatrix.count; mesh.instanceMatrix.array.fill(0); mesh.setColorAt(0, shade); scene.add(mesh); }
  const crumbs = [];
  let nextBit = 0;
  let nextMark = 0;
  const goods = Object.fromEntries(Object.entries({ ...guns, ...pickups }).map(([kind, shape]) => { const mesh = new THREE.InstancedMesh(shape, paint, 90); mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh); return [kind, mesh]; }));
  const halo = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.56, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: 0.85, depthWrite: false }), 220);
  halo.frustumCulled = false;
  scene.add(halo);

  function burst(x, y, z, color, count, speed, size) {
    shade.set(color);
    for (let index = 0; index < count; index++) {
      const slot = nextBit++ % 320;
      const angle = Math.random() * 6.28;
      const rise = Math.random();
      crumbs[slot] = { x, y, z, vx: Math.cos(angle) * speed * (1 - rise * 0.5), vy: rise * speed * 1.1, vz: Math.sin(angle) * speed * (1 - rise * 0.5), life: 0.5 + Math.random() * 0.45, size: size * (0.5 + Math.random()) };
      bits.setColorAt(slot, shade);
    }
    bits.instanceColor.needsUpdate = true;
  }
  const normal = new THREE.Vector3();
  function stain(x, y, z, color, size) {
    const ground = land.height(x, z);
    let best = Math.abs(y - ground) < 0.95 ? 0.5 : 0.8;
    if (best === 0.5) { normal.set(land.height(x - 0.6, z) - land.height(x + 0.6, z), 1.2, land.height(x, z - 0.6) - land.height(x, z + 0.6)).normalize(); y = ground + 0.03; } else normal.set(0, 0, 0);
    for (const box of land.near(x, z)) {
      if (box.kind === 'hidden' || x < box.x0 - 0.3 || x > box.x1 + 0.3 || y < box.y0 - 0.3 || y > box.y1 + 0.3 || z < box.z0 - 0.3 || z > box.z1 + 0.3) continue;
      for (const [away, nx, ny, nz] of [[Math.abs(x - box.x0), -1, 0, 0], [Math.abs(x - box.x1), 1, 0, 0], [Math.abs(z - box.z0), 0, 0, -1], [Math.abs(z - box.z1), 0, 0, 1], [Math.abs(y - box.y1), 0, 1, 0]]) if (away < best && away < 0.3) { best = away; normal.set(nx, ny, nz); }
    }
    if (!normal.lengthSq()) return;
    const slot = nextMark++ % 420;
    spot.position.set(x + normal.x * 0.03, y + normal.y * 0.03, z + normal.z * 0.03);
    spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    spot.rotateZ(Math.random() * 6.28);
    spot.scale.setScalar(size * (0.8 + Math.random() * 0.5));
    spot.updateMatrix();
    marks.setMatrixAt(slot, spot.matrix);
    marks.setColorAt(slot, shade.set(color));
    marks.instanceMatrix.needsUpdate = marks.instanceColor.needsUpdate = true;
  }

  function pose(fighter, parts, alpha, dt, time) {
    const { root, body, head, near, far, right, left, gun, sail } = parts;
    root.visible = fighter.alive && fighter.mode !== 'aboard';
    if (!root.visible) { parts.x = undefined; return; }
    if (parts.x === undefined) Object.assign(parts, { x: fighter.x, y: fighter.y, z: fighter.z });
    root.position.set(mix(parts.x, fighter.x, alpha), mix(parts.y, fighter.y, alpha), mix(parts.z, fighter.z, alpha));
    root.rotation.y = -fighter.yaw;
    const gliding = fighter.mode === 'glide';
    sail.visible = gliding;
    gun.visible = !gliding;
    const pace = Math.min(1, Math.hypot(fighter.vx, fighter.vz) / 6);
    const along = fighter.vx * Math.cos(fighter.yaw) + fighter.vz * Math.sin(fighter.yaw) < -0.5 ? -1 : 1;
    const swing = Math.sin(fighter.step * 1.55) * 0.85 * pace * along;
    const ease = 1 - Math.exp(-dt * 16);
    const turn = (part, z) => { part.rotation.z += (z - part.rotation.z) * ease; };
    if (gliding) {
      turn(near, -0.75 + Math.sin(time * 3) * 0.1); turn(far, -0.55 + Math.cos(time * 3) * 0.1); turn(right, 3); turn(left, 3); turn(body, -0.25); head.rotation.z = 0;
      sail.rotation.set(Math.sin(time * 1.4 + fighter.index) * 0.1, 0, fighter.pitch * 0.35);
    } else {
      turn(near, fighter.grounded ? swing : 0.7); turn(far, fighter.grounded ? -swing : -0.45);
      near.position.y = far.position.y = 0.85;
      turn(body, -0.1 * pace);
      head.rotation.z = fighter.pitch * 0.6;
      const lift = Math.PI / 2 + fighter.pitch + fighter.kick * 0.12;
      right.rotation.z = lift; left.rotation.z = lift; left.rotation.x = -0.32; right.rotation.x = 0.05;
      const reload = fighter.loading > 0 ? Math.sin(time * 14) * 0.12 - 0.5 : 0;
      gun.geometry = guns[fighter.slots[fighter.slot].kind];
      gun.position.set(0.42 * Math.cos(fighter.pitch) - fighter.kick * 0.07, 1.4 + 0.42 * Math.sin(fighter.pitch), 0.24);
      gun.rotation.z = fighter.pitch + reload;
    }
    body.position.y = 0.82 + (fighter.grounded ? Math.abs(Math.sin(fighter.step * 1.55)) * 0.05 * pace : 0);
  }

  const eye = new THREE.Vector3();
  const view = { zoom: 66, shake: 0 };
  return {
    stage, view, burst, stain,
    /** Clears the last match's paint and starts showing a new one. */
    begin(next) {
      match = next;
      crumbs.length = 0;
      for (const mesh of [bits, marks]) { mesh.instanceMatrix.array.fill(0); mesh.instanceMatrix.needsUpdate = true; }
      for (const parts of people) parts.x = undefined;
    },
    remember() { match.fighters.forEach((fighter, index) => { const parts = people[index]; if (parts.x !== undefined) Object.assign(parts, { x: fighter.x, y: fighter.y, z: fighter.z }); }); },
    seen: (index) => people[index].root.position,
    draw(from, dt, alpha, fogged) {
      const { time, storm, plane, balls, loot } = match;
      camera.position.set(from.x, from.y, from.z);
      if (view.shake > 0) { view.shake = Math.max(0, view.shake - dt); camera.position.x += (Math.random() - 0.5) * view.shake * 0.4; camera.position.y += (Math.random() - 0.5) * view.shake * 0.4; }
      camera.lookAt(eye.set(camera.position.x + from.dx, camera.position.y + from.dy, camera.position.z + from.dz));
      const zoom = camera.fov + (view.zoom - camera.fov) * (1 - Math.exp(-dt * 14));
      if (Math.abs(zoom - camera.fov) > 0.01) { camera.fov = zoom; camera.updateProjectionMatrix(); }
      dome.position.set(from.x, 0, from.z);
      const focus = people[0].root.visible ? people[0].root.position : camera.position;
      sun.target.position.set(Math.round(focus.x / 2) * 2, focus.y, Math.round(focus.z / 2) * 2);
      sun.position.copy(sun.target.position).add(eye.set(58, 88, 34));
      scene.fog.near += ((fogged ? 4 : 60) - scene.fog.near) * (1 - Math.exp(-dt * 3));
      scene.fog.far += ((fogged ? 62 : 330) - scene.fog.far) * (1 - Math.exp(-dt * 3));
      sea.material.uniforms.time.value = calm ? 0 : time;
      wall.material.uniforms.time.value = calm ? 0 : time;
      wall.material.uniforms.size.value = Math.max(6, Math.round(storm.radius / 4) * 4);
      wall.position.set(storm.x, -6, storm.z);
      wall.scale.set(storm.radius, 92, storm.radius);
      ferry.visible = plane.t < 260;
      ferry.position.set(plane.x, plane.y + 1.5, plane.z);
      ferry.rotation.y = -Math.atan2(plane.dz, plane.dx);
      ferry.rotation.x = Math.sin(time * 0.8) * 0.04;
      match.fighters.forEach((fighter, index) => pose(fighter, people[index], alpha, dt, time));
      // With your back to a wall the camera is almost inside you, so you step out of the picture.
      if (match.player.mode === 'foot' && Math.hypot(people[0].root.position.x - from.x, people[0].root.position.y + 1.5 - from.y, people[0].root.position.z - from.z) < 1.25) people[0].root.visible = false;

      shots.count = Math.min(260, balls.length);
      for (let index = 0; index < shots.count; index++) {
        const ball = balls[index];
        const speed = ball.gun.speed;
        eye.set(ball.dx * speed, ball.dy * speed - ball.fall, ball.dz * speed).normalize();
        spot.position.set(ball.x, ball.y, ball.z);
        spot.quaternion.setFromUnitVectors(up, eye);
        spot.scale.set(ball.big ? 3 : 1, ball.big ? 3 : 1 + speed * 0.09, ball.big ? 3 : 1);
        spot.updateMatrix();
        shots.setMatrixAt(index, spot.matrix);
        shots.setColorAt(index, shade.set(ball.from.color));
      }
      shots.instanceMatrix.needsUpdate = true;
      if (shots.instanceColor) shots.instanceColor.needsUpdate = true;

      for (let slot = 0; slot < crumbs.length; slot++) {
        const crumb = crumbs[slot];
        if (!crumb || crumb.life < -0.1) continue;
        crumb.life -= dt; crumb.vy -= 17 * dt;
        crumb.x += crumb.vx * dt; crumb.y += crumb.vy * dt; crumb.z += crumb.vz * dt;
        spot.position.set(crumb.x, crumb.y, crumb.z);
        spot.rotation.set(crumb.x, crumb.y, 0);
        spot.scale.setScalar(Math.max(0, Math.min(1, crumb.life * 4)) * crumb.size);
        spot.updateMatrix();
        bits.setMatrixAt(slot, spot.matrix);
      }
      bits.instanceMatrix.needsUpdate = true;

      const counts = {};
      halo.count = 0;
      for (const item of loot) {
        const mesh = goods[item.kind];
        const index = counts[item.kind] ?? 0;
        if (index >= 90 || (item.x - from.x) ** 2 + (item.z - from.z) ** 2 > 14400) continue;
        counts[item.kind] = index + 1;
        const gun = item.kind in guns;
        spot.position.set(item.x, item.y + 0.62 + Math.sin(time * 2.4 + item.x) * 0.08, item.z);
        spot.rotation.set(0, time * 1.4 + item.z, gun ? 0.25 : 0);
        spot.scale.setScalar(gun ? 1.45 : 1.15);
        spot.updateMatrix();
        mesh.setMatrixAt(index, spot.matrix);
        if (halo.count >= 220) continue;
        spot.position.y = item.y + 0.06; spot.rotation.set(0, 0, 0); spot.scale.setScalar(1.2); spot.updateMatrix();
        halo.setMatrixAt(halo.count++, spot.matrix);
      }
      halo.instanceMatrix.needsUpdate = true;
      for (const [kind, mesh] of Object.entries(goods)) { mesh.count = counts[kind] ?? 0; mesh.instanceMatrix.needsUpdate = true; }
      stage.render(dt);
    },
    dispose() { stage.dispose(); depth.dispose(); },
  };
}
