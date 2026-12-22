import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraFor, screenPoints } from '../../src/components/desk-os/projection.js';
import { fitScreen } from '../../src/components/desk-os/screen.js';
import data from '../../public/assets/desk-room/room.json' with { type: 'json' };
test('all 48 camera projections match the Cycles screen within a pixel', () => {
  assert.equal(data.frames.length, 48);
  const node = { style: {}, offsetWidth: 1920, offsetHeight: 1080, parentElement: { offsetWidth: 1920 } };
  for (const pose of data.frames) {
    const points = screenPoints(cameraFor(pose, data.fov), data.corners);
    fitScreen(node, points);
    const m = node.style.transform.slice(9, -1).split(',').map(Number);
    for (const [i, [u, v]] of pose.screen.entries()) {
      const x = i === 1 || i === 2 ? 1920 : 0;
      const y = i >= 2 ? 1080 : 0;
      const d = 1 + x * m[3] + y * m[7];
      assert.ok(Math.abs((x * m[0] + y * m[4] + m[12]) / d - u * 1920) < 1);
      assert.ok(Math.abs((x * m[1] + y * m[5] + m[13]) / d - v * 1920) < 1);
    }
  }
});
