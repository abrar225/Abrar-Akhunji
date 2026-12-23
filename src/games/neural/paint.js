import { columns, layers, pests, reachOf, rowCount } from './net';

const turn = Math.PI * 2;
const ink = '#102c49';
const tints = { conv: '#ff7a45', relu: '#159a8c', pool: '#2f7fd6', drop: '#7a55d8', attend: '#d93a63', norm: '#5f9a35' };

/** Draws one layer's picture, centred on 0,0 and one unit wide. The board and the buttons share it. */
export function drawLayer(context, kind, { angle = -Math.PI / 2, time = 0, fire = 0, level = 0 } = {}) {
  const box = (x, y, w, h, radius, fill) => { context.fillStyle = fill; context.beginPath(); context.roundRect(x, y, w, h, radius); context.fill(); };
  const dot = (x, y, radius, fill) => { context.fillStyle = fill; context.beginPath(); context.arc(x, y, radius, 0, turn); context.fill(); };
  const tint = tints[kind];
  box(-0.43, -0.39, 0.86, 0.86, 0.17, '#102c4938');
  box(-0.43, -0.43, 0.86, 0.86, 0.17, '#fff');
  box(-0.37, -0.37, 0.74, 0.74, 0.12, tint);
  context.lineCap = context.lineJoin = 'round';
  context.strokeStyle = '#fff';
  if (kind === 'conv') {
    const on = Math.floor(time * 6) % 4;
    for (let cell = 0; cell < 9; cell++) { const [x, y] = [cell % 3, Math.floor(cell / 3)]; const lit = x >= on % 2 && x < on % 2 + 2 && y >= on >> 1 && y < (on >> 1) + 2; box(-0.26 + x * 0.18, -0.26 + y * 0.18, 0.155, 0.155, 0.035, lit ? '#fff' : '#ffffff70'); }
  } else if (kind === 'relu') {
    context.lineWidth = 0.09;
    context.beginPath(); context.moveTo(-0.25, 0.17); context.lineTo(-0.02, 0.17); context.lineTo(0.24, -0.22 - fire * 0.05); context.stroke();
    dot(-0.02, 0.17, 0.07, '#fff');
  } else if (kind === 'pool') {
    const squash = 1 + fire * 0.2;
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x * 0.145 * squash - 0.115, y * 0.145 * squash - 0.115, 0.23, 0.23, 0.05, '#ffffff8c');
    box(-0.11, -0.11, 0.22, 0.22, 0.05, '#fff');
  } else if (kind === 'drop') {
    for (let cell = 0; cell < 9; cell++) { const [x, y] = [(cell % 3 - 1) * 0.2, (Math.floor(cell / 3) - 1) * 0.2]; if ((cell * 7 + Math.floor(time * 2.2)) % 5 < 2) { context.lineWidth = 0.028; context.beginPath(); context.arc(x, y, 0.06, 0, turn); context.stroke(); } else dot(x, y, 0.075, '#fff'); }
  } else if (kind === 'attend') {
    context.fillStyle = '#fff';
    context.beginPath(); context.moveTo(-0.29, 0); context.quadraticCurveTo(0, -0.34, 0.29, 0); context.quadraticCurveTo(0, 0.34, -0.29, 0); context.fill();
    dot(Math.cos(angle) * 0.075, Math.sin(angle) * 0.055, 0.115, ink);
    dot(Math.cos(angle) * 0.075 + 0.035, Math.sin(angle) * 0.055 - 0.035, 0.034, '#fff');
  } else {
    context.lineWidth = 0.075;
    context.beginPath();
    for (let step = 0; step <= 20; step++) { const x = -0.27 + step * 0.027; context.lineTo(x, 0.17 - 0.37 * Math.exp(-((x / 0.115) ** 2))); }
    context.stroke();
  }
  for (let pip = 0; pip < level; pip++) dot(-0.1 + pip * 0.2 + (level === 1 ? 0.1 : 0), 0.43, 0.075, ink);
  for (let pip = 0; pip < level; pip++) dot(-0.1 + pip * 0.2 + (level === 1 ? 0.1 : 0), 0.43, 0.047, '#ffd34d');
}

export function createPainter(canvas, calm) {
  const context = canvas.getContext('2d');
  const marks = [];
  let [scale, left, top, width, height] = [1, 0, 0, 1, 1];

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    [width, height] = [canvas.clientWidth, canvas.clientHeight];
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const short = height < 520;
    const [above, below] = short ? [50, 74] : [66, width < 760 ? 190 : 118];
    scale = Math.min((width - 12) / (columns + 0.5), (height - above - below) / (rowCount + 0.3));
    left = (width - columns * scale) / 2;
    top = above + (height - above - below - rowCount * scale) / 2;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  const cell = (clientX, clientY) => { const frame = canvas.getBoundingClientRect(); return [Math.floor((clientX - frame.left - left) / scale), Math.floor((clientY - frame.top - top) / scale)]; };
  const dot = (x, y, radius, fill) => { context.fillStyle = fill; context.beginPath(); context.arc(x, y, radius, 0, turn); context.fill(); };

  function board(net, time) {
    context.fillStyle = '#e9e1cf';
    context.fillRect(0, 0, width, height);
    context.save();
    context.translate(left, top);
    context.scale(scale, scale);
    context.fillStyle = '#102c4926';
    context.beginPath(); context.roundRect(-0.12, 0.02, columns + 0.24, rowCount + 0.24, 0.35); context.fill();
    context.fillStyle = '#fffcf4';
    context.beginPath(); context.roundRect(-0.12, -0.12, columns + 0.24, rowCount + 0.24, 0.35); context.fill();
    context.strokeStyle = '#a9c6dd80';
    for (let line = 0; line <= columns * 2; line++) { context.lineWidth = line % 2 ? 0.012 : 0.026; context.beginPath(); context.moveTo(line / 2, 0); context.lineTo(line / 2, rowCount); context.stroke(); }
    for (let line = 0; line <= rowCount * 2; line++) { context.lineWidth = line % 2 ? 0.012 : 0.026; context.beginPath(); context.moveTo(0, line / 2); context.lineTo(columns, line / 2); context.stroke(); }
    context.beginPath(); context.rect(-0.12, -0.12, columns + 0.24, rowCount + 0.24); context.clip();
    context.translate(0.5, 0.5);
    context.lineCap = 'butt';
    context.lineJoin = 'round';
    for (const [thick, color] of [[0.9, '#b9d3e8'], [0.76, '#dcebf6']]) for (const { paths } of [net.map]) for (const corners of paths) {
      context.lineWidth = thick;
      context.strokeStyle = color;
      context.beginPath();
      corners.forEach(([x, y]) => context.lineTo(x, y));
      context.stroke();
    }
    context.lineWidth = 0.06;
    context.lineCap = 'round';
    context.strokeStyle = '#5b96c4';
    for (const [index, { length }] of net.paths.entries()) for (let along = ((calm ? 0 : time * 0.5) % 1.5) + index * 0.75; along < length; along += 1.5) {
      const [x, y] = net.where(index, along);
      const [ax, ay] = net.where(index, along + 0.01);
      const way = Math.atan2(ay - y, ax - x);
      context.beginPath();
      context.moveTo(x - Math.cos(way - 0.7) * 0.15, y - Math.sin(way - 0.7) * 0.15); context.lineTo(x, y); context.lineTo(x - Math.cos(way + 0.7) * 0.15, y - Math.sin(way + 0.7) * 0.15);
      context.stroke();
    }
    // The output node fills with your accuracy.
    const [, exit] = net.map.paths[0].at(-1);
    const share = net.accuracy / 100;
    dot(columns - 1, exit, 0.62, '#fff');
    context.lineWidth = 0.13;
    context.strokeStyle = '#dbe4ec';
    context.beginPath(); context.arc(columns - 1, exit, 0.5, 0, turn); context.stroke();
    context.strokeStyle = share > 0.6 ? '#3f9b5a' : share > 0.3 ? '#e09a1f' : '#d9402b';
    context.beginPath(); context.arc(columns - 1, exit, 0.5, -Math.PI / 2, -Math.PI / 2 + turn * share); context.stroke();
    context.fillStyle = ink;
    context.font = '700 0.36px "Patch Display", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(Math.ceil(net.accuracy), columns - 1, exit + 0.02);
  }

  function pest(item, time) {
    const { kind, x, y, health, full, slow, hit, age } = item;
    const { size, armour } = pests[kind];
    const jitter = calm ? 0 : 1;
    context.save();
    context.translate(x, y);
    context.fillStyle = '#102c4924';
    context.beginPath(); context.ellipse(0, size * 0.95, size * 0.9, size * 0.28, 0, 0, turn); context.fill();
    const face = (gap, eye, height = 0) => { for (const side of [-1, 1]) { dot(side * gap, height, eye, '#fff'); dot(side * gap + eye * 0.35, height + eye * 0.1, eye * 0.52, ink); } };
    const loop = (bumps, depth, color, spin = 0) => { context.fillStyle = color; context.beginPath(); for (let step = 0; step <= 40; step++) { const angle = step / 40 * turn; const reach = size * (1 + depth * Math.sin(angle * bumps + spin)); context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach); } context.fill(); };
    if (kind === 'noise') { loop(9, 0.2, '#55637c', Math.floor(age * 14) * jitter * 1.7); face(0.085, 0.075); }
    else if (kind === 'outlier') { context.fillStyle = '#e8892b'; context.beginPath(); for (let point = 0; point < 10; point++) { const angle = point / 10 * turn + age * 5 * jitter; const reach = size * (point % 2 ? 0.55 : 1.2); context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach); } context.fill(); face(0.065, 0.06); }
    else if (kind === 'bias') { context.rotate(0.16 + Math.sin(age * 4) * 0.05 * jitter); context.fillStyle = '#3b4a68'; context.beginPath(); context.roundRect(-size, -size * 0.9, size * 2, size * 1.8, 0.09); context.fill(); context.fillStyle = '#6f82a8'; context.beginPath(); context.roundRect(-size, -size * 0.9, size * 2, size * 0.5, 0.09); context.fill(); face(0.12, 0.085, 0.07); }
    else if (kind === 'overfit') { loop(5, 0.16, '#c04a8f', age * 3 * jitter); for (const [a, b, r] of [[-0.13, -0.09, 0.075], [0.12, -0.06, 0.085], [-0.01, 0.13, 0.07]]) { dot(a, b, r, '#fff'); dot(a + 0.025, b, r * 0.5, ink); } }
    else if (kind === 'adversary') { context.globalAlpha = 0.72 + 0.28 * Math.sin(age * 6); context.fillStyle = '#2b2140'; context.beginPath(); context.moveTo(0, -size * 1.25); context.lineTo(size * 1.05, 0); context.lineTo(0, size * 1.1); context.lineTo(-size * 1.05, 0); context.fill(); context.fillStyle = '#fff'; context.beginPath(); context.roundRect(-size * 0.7, -0.1, size * 1.4, 0.17, 0.08); context.fill(); dot(-0.09, -0.015, 0.045, '#d93a63'); dot(0.09, -0.015, 0.045, '#d93a63'); context.globalAlpha = 1; }
    else {
      const rings = kind === 'drift' ? ['#1f6f8f', '#3f9fbd', '#8fd0df'] : ['#0b0f1d', '#33295e', '#8a6fd0'];
      rings.forEach((color, ring) => { context.fillStyle = color; context.beginPath(); for (let step = 0; step <= 40; step++) { const angle = step / 40 * turn; const reach = size * (1 - ring * 0.27) * (1 + 0.09 * Math.sin(angle * 6 + age * (2 + ring) * jitter)); context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach); } context.fill(); });
      face(0.17, 0.13, -0.02);
    }
    if (hit > 0) { context.globalAlpha = hit * 5; dot(0, 0, size * 1.05, '#fff'); context.globalAlpha = 1; }
    if (slow > 0) { context.strokeStyle = '#7a55d8'; context.lineWidth = 0.045; context.setLineDash([0.1, 0.09]); context.beginPath(); context.arc(0, 0, size + 0.09, time, time + turn); context.stroke(); context.setLineDash([]); }
    context.restore();
    if (health < full) { const wide = Math.max(0.5, size * 1.6); context.fillStyle = '#102c4966'; context.beginPath(); context.roundRect(x - wide / 2, y - size - 0.24, wide, 0.09, 0.045); context.fill(); context.fillStyle = armour ? '#e09a1f' : '#d9402b'; context.beginPath(); context.roundRect(x - wide / 2, y - size - 0.24, wide * Math.max(0.05, health / full), 0.09, 0.045); context.fill(); }
  }

  function draw(net, dt, { cursor, chosen, picked, showCursor }) {
    const time = net.time;
    board(net, time);
    const reach = (x, y, range, good) => { context.fillStyle = good ? '#2f7fd61f' : '#d9402b24'; context.strokeStyle = good ? '#2f7fd6' : '#d9402b'; context.lineWidth = 0.035; context.beginPath(); context.arc(x, y, range, 0, turn); context.fill(); context.stroke(); };
    if (picked) reach(picked.x, picked.y, reachOf(picked.kind, picked.level), true);
    for (const tower of net.towers) {
      if (tower.kind === 'drop' && net.active) { context.fillStyle = '#7a55d814'; context.beginPath(); context.arc(tower.x, tower.y, reachOf('drop', tower.level), 0, turn); context.fill(); }
      context.save();
      context.translate(tower.x, tower.y);
      const push = 1 + (calm ? 0 : tower.fire * 0.05);
      context.scale(push, push);
      if (tower.numb > 0) context.globalAlpha = 0.5;
      if (tower.boost) { context.strokeStyle = '#5f9a35'; context.lineWidth = 0.05; context.beginPath(); context.roundRect(-0.47, -0.47, 0.94, 0.94, 0.2); context.stroke(); }
      drawLayer(context, tower.kind, { ...tower, time: tower.kind === 'drop' || net.active ? time : 0 });
      context.restore();
    }
    for (const item of net.pests) pest(item, time);
    for (const tower of net.towers) if (tower.kind === 'attend' && tower.target?.health > 0 && tower.heat) {
      context.lineCap = 'round';
      for (const [thick, color] of [[0.09 + tower.heat * 0.14, '#d93a6355'], [0.035 + tower.heat * 0.05, '#ffd9e2']]) { context.strokeStyle = color; context.lineWidth = thick; context.beginPath(); context.moveTo(tower.x, tower.y); context.lineTo(tower.target.x, tower.target.y); context.stroke(); }
    }
    for (const shot of net.shots) {
      if (shot.kind === 'conv') { context.save(); context.translate(shot.x, shot.y); context.rotate(shot.t * 12); context.fillStyle = tints.conv; context.beginPath(); context.roundRect(-0.075, -0.075, 0.15, 0.15, 0.03); context.fill(); context.restore(); continue; }
      const whole = Math.hypot(shot.tx - shot.fromX, shot.ty - shot.fromY) || 1;
      const share = 1 - Math.hypot(shot.tx - shot.x, shot.ty - shot.y) / whole;
      dot(shot.x, shot.y - Math.sin(share * Math.PI) * 0.8, 0.13, tints.pool);
    }
    for (const mark of marks) {
      mark.life -= dt;
      const share = Math.max(0, mark.life / mark.full);
      context.globalAlpha = share;
      if (mark.type === 'cut') { context.strokeStyle = tints.relu; context.lineCap = 'round'; context.lineWidth = 0.14 * share + 0.03; context.beginPath(); context.moveTo(mark.x + Math.cos(mark.angle) * 0.4, mark.y + Math.sin(mark.angle) * 0.4); context.lineTo(mark.x + Math.cos(mark.angle) * mark.reach, mark.y + Math.sin(mark.angle) * mark.reach); context.stroke(); }
      else if (mark.type === 'squash') { context.strokeStyle = tints.pool; context.fillStyle = '#2f7fd63d'; context.lineWidth = 0.07; const size = mark.size * (1 - share * 0.35); context.beginPath(); context.roundRect(mark.x - size, mark.y - size, size * 2, size * 2, 0.18); context.fill(); context.stroke(); }
      else if (mark.type === 'bit') { mark.x += mark.vx * dt; mark.y += mark.vy * dt; dot(mark.x, mark.y, 0.07 * share + 0.02, mark.color); }
      else if (mark.type === 'text') { mark.y -= dt * 0.7; context.fillStyle = mark.color; context.font = '700 0.32px "Patch Body", sans-serif'; context.textAlign = 'center'; context.fillText(mark.text, mark.x, mark.y); }
      context.globalAlpha = 1;
    }
    for (let index = marks.length - 1; index >= 0; index--) if (marks[index].life <= 0) marks.splice(index, 1);

    if (showCursor && cursor) {
      const [x, y] = cursor;
      const free = net.free(x, y);
      if (chosen && free) {
        const good = net.money >= layers[chosen].cost;
        reach(x, y, reachOf(chosen), good);
        context.save(); context.translate(x, y); context.globalAlpha = 0.75; drawLayer(context, chosen); context.restore();
      }
      context.strokeStyle = chosen && !free && !net.at(x, y) ? '#d9402b' : ink;
      context.lineWidth = 0.055;
      context.beginPath(); context.roundRect(x - 0.48, y - 0.48, 0.96, 0.96, 0.18); context.stroke();
    }
    context.restore();
  }

  function mark(event) {
    const { type, x, y } = event;
    const add = (extra) => { if (marks.length < 260) marks.push(extra); };
    if (type === 'cut') add({ ...event, life: 0.2, full: 0.2 });
    else if (type === 'squash') add({ ...event, life: 0.3, full: 0.3 });
    else if (type === 'gone' || type === 'dropped') {
      for (let bit = 0; bit < (calm ? 0 : 7); bit++) { const angle = Math.random() * turn; add({ type: 'bit', x, y, vx: Math.cos(angle) * 2, vy: Math.sin(angle) * 2, color: type === 'dropped' ? tints.drop : '#55637c', life: 0.35, full: 0.35 }); }
      add({ type: 'text', x, y: y - 0.2, text: type === 'dropped' ? 'Dropped' : `+${event.pay}`, color: type === 'dropped' ? tints.drop : '#2f7a45', life: 0.8, full: 0.8 });
    } else if (type === 'miss') add({ type: 'text', x, y: y - 0.3, text: 'Fooled', color: '#2b2140', life: 0.5, full: 0.5 });
    else if (type === 'leak') add({ type: 'text', x: x - 0.6, y: y - 0.8, text: `−${event.cost}%`, color: '#d9402b', life: 1.2, full: 1.2 });
  }
  resize();
  return { draw, resize, cell, mark, clear: () => { marks.length = 0; } };
}
