// One sheet of paper that really folds: corners, sides, spine and wings turn about their crease lines.
// The Contact letter folds from flat, and the Hire plane is the same sheet with every fold finished.
export const sheetHeight = 2.8;
const sideCrease = sheetHeight - (1 + Math.SQRT2);
const wingCrease = .3;
// The folded corner reaches past the side crease, so the part beyond it is a piece of its own.
const cornerCrease = sheetHeight - (Math.SQRT2 - 1);
const balance = 1.25;
const eye = 9;

const clamp = value => Math.min(1, Math.max(0, value));
const ease = value => value * value * (3 - 2 * value);
const span = (value, from, to) => ease(clamp((value - from) / (to - from)));

/** Folding progress from 0 (flat letter) to 1 (finished plane), as crease angles. */
export function foldsAt(progress) {
  return {
    corner: span(progress, 0, .3) * 179,
    side: span(progress, .24, .56) * 179,
    spine: span(progress, .52, .8) * 84,
    wing: span(progress, .7, 1) * 90,
  };
}

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const move = (m, [x, y, z]) => [
  m[0] * x + m[1] * y + m[2] * z + m[3],
  m[4] * x + m[5] * y + m[6] * z + m[7],
  m[8] * x + m[9] * y + m[10] * z + m[11],
];

function multiply(a, b) {
  const result = [];
  for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) {
    let value = column === 3 ? a[row * 4 + 3] : 0;
    for (let index = 0; index < 3; index++) value += a[row * 4 + index] * b[index * 4 + column];
    result.push(value);
  }
  return result;
}

function turnAbout([px, py], [qx, qy], degrees) {
  const length = Math.hypot(qx - px, qy - py);
  const x = (qx - px) / length;
  const y = (qy - py) / length;
  const angle = degrees * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rest = 1 - cos;
  const matrix = [
    cos + x * x * rest, x * y * rest, y * sin, 0,
    x * y * rest, cos + y * y * rest, -x * sin, 0,
    -y * sin, x * sin, cos, 0,
  ];
  const [mx, my, mz] = move(matrix, [px, py, 0]);
  matrix[3] = px - mx;
  matrix[7] = py - my;
  matrix[11] = -mz;
  return matrix;
}

function regions(side) {
  const nose = [0, sheetHeight];
  const at = (x, y) => [x * side, y];
  return {
    keel: [nose, at(wingCrease, 0), [0, 0]],
    wing: [nose, at(1, sideCrease), at(1, 0), at(wingCrease, 0)],
    flap: [nose, at(1, sheetHeight - 1), at(1, sideCrease)],
    corner: [nose, at(1, cornerCrease), at(1, sheetHeight - 1)],
    tuck: [nose, at(1, sheetHeight), at(1, cornerCrease)],
  };
}

// Handwriting: horizontal strokes cut to each region, so they fold with the paper.
function strokesIn(polygon) {
  const strokes = [];
  for (let line = 0; line < 9; line++) {
    const y = sheetHeight - .62 - line * .2;
    const reach = line === 8 ? -.1 : .74 - (line * 37 % 5) * .06;
    const hits = [];
    polygon.forEach(([ax, ay], index) => {
      const [bx, by] = polygon[(index + 1) % polygon.length];
      if ((ay > y) !== (by > y)) hits.push(ax + (y - ay) / (by - ay) * (bx - ax));
    });
    if (hits.length < 2) continue;
    const from = Math.max(-.74, Math.min(...hits));
    const to = Math.min(reach, Math.max(...hits));
    if (to - from > .02) strokes.push([[from, y], [to, y]]);
  }
  return strokes;
}

const parts = [1, -1].map(side => {
  const shape = regions(side);
  return { side, shape, strokes: Object.fromEntries(Object.entries(shape).map(([name, polygon]) => [name, strokesIn(polygon)])) };
});

export function foldSheet({ corner, side: sides, spine, wing }) {
  return parts.flatMap(({ side, shape, strokes }) => {
    const nose = [0, sheetHeight];
    const keel = multiply(identity, turnAbout(nose, [0, 0], -side * spine));
    const wings = multiply(keel, turnAbout(nose, [wingCrease * side, 0], side * wing));
    const flap = multiply(wings, turnAbout(nose, [side, sideCrease], side * sides));
    const tip = multiply(flap, turnAbout(nose, [side, sheetHeight - 1], side * corner));
    const tuck = multiply(tip, turnAbout(nose, [side, cornerCrease], -side * sides));
    const place = matrix => ([x, y]) => {
      const point = move(matrix, [x, y, 0]);
      return [point[0], point[1] - balance, point[2]];
    };
    return [['keel', keel, 0], ['wing', wings, 1], ['flap', flap, 3], ['corner', tip, 2], ['tuck', tuck, 2]].map(([name, matrix, layer]) => ({
      name, layer, points: shape[name].map(place(matrix)), strokes: strokes[name].map(stroke => stroke.map(place(matrix))), flip: side,
    }));
  });
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const length = Math.hypot(...a) || 1; return a.map(value => value / length); };

/** Points the nose along (x, y) on screen; bank rolls the wings and pitch shows more of the back. */
export function planeAxes(x, y, bank = 0, pitch = .5) {
  const forward = unit([x, -y, -.12]);
  const lifted = [0, pitch, 1];
  const along = dot(lifted, forward);
  const up = unit(lifted.map((value, index) => value - along * forward[index]));
  const right = cross(forward, up);
  const cos = Math.cos(bank);
  const sin = Math.sin(bank);
  return {
    forward,
    right: right.map((value, index) => value * cos + up[index] * sin),
    up: up.map((value, index) => value * cos - right[index] * sin),
  };
}

export const flatAxes = { right: [1, 0, 0], forward: [0, 1, 0], up: [0, 0, 1] };

export function mixAxes(from, to, amount) {
  const blend = key => from[key].map((value, index) => value + (to[key][index] - value) * amount);
  const forward = unit(blend('forward'));
  const roughUp = blend('up');
  const along = dot(roughUp, forward);
  const up = unit(roughUp.map((value, index) => value - along * forward[index]));
  return { forward, up, right: cross(forward, up) };
}

const light = unit([-.42, .62, .9]);

/** Painter-sorted polygons in screen units, y down, centred on the sheet's balance point. */
export function projectSheet(faces, axes, scaleX = 1, scaleY = scaleX) {
  const view = ([x, y, z]) => [0, 1, 2].map(index => axes.right[index] * x * scaleX + axes.forward[index] * y * scaleY + axes.up[index] * z * scaleX);
  const flat = ([x, y, z]) => { const near = eye / (eye - z); return [x * near, -y * near]; };
  const depth = Math.max(scaleX, scaleY);
  return faces.map(({ points, strokes, layer, flip }) => {
    const seen = points.map(point => view(point).map(value => value / depth));
    const edge = index => seen[index].map((value, axis) => value - seen[0][axis]);
    const normal = unit(cross(edge(1), edge(2))).map(value => value * -flip);
    const front = normal[2] >= 0;
    const middle = seen.reduce((sum, point) => sum + point[2], 0) / seen.length;
    return {
      points: seen.map(point => flat(point).map(value => value * depth)),
      strokes: front ? strokes.map(stroke => stroke.map(point => flat(view(point).map(value => value / depth)).map(value => value * depth))) : [],
      shade: .5 + .5 * Math.abs(dot(normal, light)),
      order: middle + layer * .004 * Math.sign(axes.up[2] || 1),
    };
  }).sort((a, b) => a.order - b.order);
}

const paper = [[150, 188, 222], [255, 255, 255]];
export const paperColor = shade => `rgb(${paper[0].map((low, index) => Math.round(mixValue(low, paper[1][index], shade))).join(' ')})`;
function mixValue(from, to, amount) { return from + (to - from) * clamp((amount - .5) * 2.1); }

export function drawSheet(context, polygons, { ink = '#102c49', strokeAlpha = 0, line = 1.2 } = {}) {
  context.lineJoin = 'round';
  for (const { points, strokes, shade } of polygons) {
    context.beginPath();
    points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.closePath();
    context.fillStyle = paperColor(shade);
    context.fill();
    context.strokeStyle = context.fillStyle;
    context.lineWidth = .7;
    context.stroke();
    if (line) {
      context.globalAlpha = .85;
      context.strokeStyle = ink;
      context.lineWidth = line;
      context.stroke();
      context.globalAlpha = 1;
    }
    if (strokeAlpha > 0) {
      context.globalAlpha = strokeAlpha * .5;
      context.strokeStyle = ink;
      context.lineWidth = 1.6;
      context.beginPath();
      for (const [from, to] of strokes) {
        context.moveTo(...from);
        context.lineTo(...to);
      }
      context.stroke();
      context.globalAlpha = 1;
    }
  }
}

/** The same drawing as SVG polygons, for the still pages and the folding steps. */
function sheetPolygons(progress, axes, scale = 40) {
  return projectSheet(foldSheet(foldsAt(progress)), axes, scale).map(({ points, strokes, shade }) => ({
    points: points.map(point => point.map(value => value.toFixed(1)).join(',')).join(' '),
    strokes: progress < .5 ? strokes.map(stroke => stroke.flat().map(value => value.toFixed(1))) : [],
    fill: paperColor(shade),
  }));
}

export const restingPlane = planeAxes(.86, -.5, .42, .55);
const foldedAxes = planeAxes(.42, -1, .3, .8);
export const foldAxes = progress => mixAxes(flatAxes, foldedAxes, Math.min(1, progress * 2));
export const sheetMarkup = (progress, axes, scale) => sheetPolygons(progress, axes, scale).map(({ points, strokes, fill }) =>
  `<polygon points="${points}" fill="${fill}" stroke="${fill}"/>${strokes.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join('')}`).join('');
