import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRoute, distanceAt, pointOn } from '../../src/patchbay/flightRoute.js';
import { foldSheet, foldsAt, sheetHeight } from '../../src/patchbay/paperPlane.js';

const near = (a, b, slack = .02) => Math.abs(a - b) <= slack;
const find = (faces, name) => faces.filter(face => face.name === name);

test('the unfolded letter is one flat sheet', () => {
  const points = foldSheet(foldsAt(0)).flatMap(face => face.points);
  assert.ok(points.every(([, , z]) => near(z, 0)));
  assert.ok(near(Math.max(...points.map(([x]) => x)), 1) && near(Math.min(...points.map(([x]) => x)), -1));
  assert.ok(near(Math.max(...points.map(([, y]) => y)) - Math.min(...points.map(([, y]) => y)), sheetHeight));
});

test('paper never stretches while it folds', () => {
  const lengths = progress => foldSheet(foldsAt(progress)).flatMap(({ points }) =>
    points.map((point, index) => Math.hypot(...point.map((value, axis) => value - points[(index + 1) % points.length][axis]))));
  const flat = lengths(0);
  for (const progress of [.2, .45, .66, 1]) lengths(progress).forEach((length, index) => assert.ok(near(length, flat[index], 1e-6)));
});

test('the finished plane is symmetric, with its keel below the wings', () => {
  const faces = foldSheet(foldsAt(1));
  const [right, left] = find(faces, 'wing');
  right.points.forEach(([x, y, z], index) => {
    const [mx, my, mz] = left.points[index];
    assert.ok(near(x, -mx, 1e-6) && near(y, my, 1e-6) && near(z, mz, 1e-6));
  });
  assert.ok(find(faces, 'keel')[0].points[1][2] < -.2);
});

test('the route passes every mark in order, loops included', () => {
  const marks = [{ x: 0, y: 100 }, { x: 400, y: 300, loop: 80 }, { x: 100, y: 900 }, { x: 300, y: 1500 }];
  const route = buildRoute(marks);
  assert.ok(route.stops.every((stop, index) => !index || stop > route.stops[index - 1]));
  assert.ok(near(pointOn(route, route.stops[2]).x, 100, 1) && near(pointOn(route, route.length).y, 1500, 1));
  assert.ok(route.stops[2] - route.stops[1] > 600 + 2 * Math.PI * 80 * .8, 'the loop adds its own length');
});

test('scrolling only ever moves the plane forward, and ends at the last mark', () => {
  const marks = [{ x: 0, y: 100 }, { x: 40, y: 380 }, { x: 400, y: 900 }, { x: 100, y: 2000 }];
  const { stops, length } = buildRoute(marks);
  let last = -1;
  for (let scroll = 0; scroll <= 2400; scroll += 40) {
    const distance = distanceAt(scroll, marks, stops, 450);
    assert.ok(distance >= last);
    last = distance;
  }
  assert.ok(near(last, length, 1));
  assert.equal(distanceAt(0, marks, stops, 450), stops[1]);
  const dip = [{ x: 0, y: 700 }, { x: 40, y: 400 }, { x: 400, y: 900 }];
  const looped = buildRoute(dip);
  assert.equal(distanceAt(0, dip, looped.stops, 450), looped.stops[1], 'a dip before a climb does not hold the plane back');
});
