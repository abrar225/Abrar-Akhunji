import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const shapes = {
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  ball: (radius, detail = 1) => new THREE.IcosahedronGeometry(radius, detail),
  tube: (top, bottom, height, sides = 10) => new THREE.CylinderGeometry(top, bottom, height, sides),
  cone: (radius, height, sides = 8) => new THREE.ConeGeometry(radius, height, sides),
};

/** Builds one shape out of many coloured pieces, so a whole model costs a single draw. Each piece is [shape, sizes, position, color, rotation]; a shape can also be a finished geometry. */
export function model(pieces) {
  const parts = pieces.map(([shape, size, [x, y, z], color, turn]) => {
    let part = typeof shape === 'string' ? shapes[shape](...size) : shape.clone();
    if (part.index) part = part.toNonIndexed();
    part.deleteAttribute('uv');
    if (typeof shape !== 'string') part.scale(...size);
    if (turn) part.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
    part.translate(x, y, z);
    if (shape !== 'ball' || size[1] < 2) part.computeVertexNormals();
    const { r, g, b } = new THREE.Color(color);
    const count = part.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) colors.set([r, g, b], index * 3);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return part;
  });
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** A renderer that fits its canvas and gives up sharpness before it gives up smoothness. */
export function createStage(canvas, { shadows = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(66, 1, 0.12, 900);
  const small = window.matchMedia('(pointer: coarse)').matches;
  let ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);
  let slow = 0;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  function fit() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
  }
  const size = new ResizeObserver(() => { fit(); renderer.render(scene, camera); });
  size.observe(canvas);
  fit();

  return {
    renderer, scene, camera, small,
    render(passed) {
      if (passed > 0.024) slow++;
      else slow = Math.max(0, slow - 0.5);
      if (slow > 40 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.3); slow = 0; fit(); }
      renderer.render(scene, camera);
    },
    dispose() {
      size.disconnect();
      scene.traverse((node) => {
        node.geometry?.dispose();
        for (const material of [node.material].flat()) { material?.map?.dispose(); material?.emissiveMap?.dispose(); material?.dispose?.(); }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
