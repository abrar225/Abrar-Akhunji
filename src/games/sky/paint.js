import { cloudPath } from '../../patchbay/skyContent';
import { projects } from '../../lib/projects';
import { body, laserOn, tile } from './run';
import { rows } from './levels';

const looks = {
  meadow: { sky: ['#4f9fe0', '#a9dbf7', '#eaf6fd'], soil: '#8a5a3c', deep: '#6d432b', top: '#5da33f', bright: '#86c85a', cloud: 1, ink: '#102c49' },
  rain: { sky: ['#445a75', '#7f97ae', '#b9c9d6'], soil: '#4b5c70', deep: '#38475a', top: '#6f8aa3', bright: '#9db5c9', cloud: 0.72, ink: '#102c49' },
  bay: { sky: ['#35407c', '#d0708a', '#ffb67a'], soil: '#a8371f', deep: '#7c2414', top: '#d9553a', bright: '#ff8a66', cloud: 0.94, ink: '#2a1836' },
  night: { sky: ['#070d20', '#142a52', '#2a3f78'], soil: '#1d2b4d', deep: '#131d38', top: '#3b5bb5', bright: '#6d93ff', cloud: 0.4, ink: '#050a18' },
  aurora: { sky: ['#0a0f2c', '#1d2f6b', '#5b4c9a'], soil: '#4a3c86', deep: '#33296a', top: '#8b79d6', bright: '#c7b8ff', cloud: 0.62, ink: '#0a0f2c' },
};
const turn = Math.PI * 2;

const load = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

// The portrait is cut into three pieces of paper: coat and head, and one piece for each leg.
function cutPuppet(image) {
  const scale = 0.24;
  const piece = (x, y, width, height, hipX, hipY) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
    return { canvas, x, y, width, height, hipX, hipY };
  };
  return { near: piece(8, 610, 190, 560, 132, 660), far: piece(196, 610, 196, 632, 262, 660), coat: piece(30, 0, 453, 752, 200, 660) };
}

export async function createPainter(canvas, calm) {
  const context = canvas.getContext('2d');
  const [figure, ...clouds] = await Promise.all([load('/assets/v5/about/abrar-cutout.webp'), ...['bank', 'tower', 'puff'].map((name) => load(cloudPath(name)))]);
  const covers = new Map();
  for (const { slug, image } of projects) load(image).then((picture) => covers.set(slug, picture)).catch(() => {});
  const puppet = cutPuppet(figure);
  const bits = [];
  const camera = { x: 0, y: 0, shake: 0, ready: false };
  let scale = 1;
  let width = 1;
  let height = 1;

  const box = (x, y, w, h, radius, fill) => { context.fillStyle = fill; context.beginPath(); context.roundRect(x, y, w, h, radius); context.fill(); };
  const dot = (x, y, radius, fill) => { context.fillStyle = fill; context.beginPath(); context.arc(x, y, radius, 0, turn); context.fill(); };
  const shape = (points, fill) => { context.fillStyle = fill; context.beginPath(); points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y))); context.closePath(); context.fill(); };

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    scale = Math.min(canvas.height / (rows * tile), canvas.width / 620);
    width = canvas.width / scale;
    height = canvas.height / scale;
  }

  function backdrop(run, look) {
    const paint = context.createLinearGradient(0, 0, 0, height);
    look.sky.forEach((color, index) => paint.addColorStop(index / 2, color));
    context.fillStyle = paint;
    context.fillRect(0, 0, width, height);
    const id = run.world.id;
    const time = calm ? 0 : run.time;
    const drift = camera.x;
    if (id === 'night' || id === 'aurora') {
      for (let index = 0; index < 90; index++) {
        const x = ((index * 137.5 - drift * 0.03) % width + width) % width;
        dot(x, (index * 71.3) % (height * 0.7), index % 7 ? 1.1 : 2, `rgb(255 255 255 / ${0.45 + 0.4 * Math.sin(time * 2 + index)})`);
      }
    }
    if (id === 'aurora') {
      for (let band = 0; band < 3; band++) {
        const glow = context.createLinearGradient(0, height * 0.05, 0, height * 0.62);
        glow.addColorStop(0, ['#5effc300', '#7fb2ff00', '#ff9bdc00'][band]);
        glow.addColorStop(0.5, ['#5effc366', '#7fb2ff55', '#ff9bdc4d'][band]);
        glow.addColorStop(1, ['#5effc300', '#7fb2ff00', '#ff9bdc00'][band]);
        context.fillStyle = glow;
        context.beginPath();
        context.moveTo(0, height);
        for (let x = 0; x <= width + 30; x += 30) context.lineTo(x, height * (0.12 + band * 0.07) + Math.sin((x + drift * 0.08) * 0.006 + time * 0.5 + band * 2) * 46);
        for (let x = width + 30; x >= 0; x -= 30) context.lineTo(x, height * (0.42 + band * 0.07) + Math.sin((x + drift * 0.08) * 0.005 + time * 0.4 + band * 2) * 60);
        context.fill();
      }
    } else dot(width * 0.76 - drift * 0.012, id === 'bay' ? height * 0.6 : height * 0.2, id === 'night' ? 34 : 50, { meadow: '#fff3bd', rain: '#dbe5ec', bay: '#fff0c2', night: '#e8efff' }[id]);
    if (id === 'bay') {
      const offset = -((drift * 0.16) % 900);
      context.strokeStyle = '#7d2b3a';
      for (let span = -1; span < 3; span++) {
        const x = offset + span * 900;
        const y = height * 0.72;
        context.lineWidth = 7;
        context.beginPath();
        context.moveTo(x, y - 330);
        context.quadraticCurveTo(x + 450, y + 270, x + 900, y - 330);
        context.stroke();
        context.lineWidth = 1.6;
        context.beginPath();
        for (let rope = 30; rope < 900; rope += 30) { const t = rope / 900; context.moveTo(x + rope, y - 330 + 1200 * t * (1 - t)); context.lineTo(x + rope, y); }
        context.stroke();
        box(x - 17, y - 350, 34, 640, 3, '#8f3340');
        box(x - 40, y, 960, 15, 0, '#6a2332');
      }
    }
    if (id === 'night') {
      const offset = -((drift * 0.22) % 190);
      for (let rack = -1; rack < width / 190 + 2; rack++) {
        const x = offset + rack * 190;
        const index = rack + Math.floor(drift * 0.22 / 190);
        const tall = 230 + ((index * 97) % 5 + 5) % 5 * 56;
        box(x, height - tall, 150, tall, 6, '#101c3c');
        for (let unit = 0; unit < tall / 26 - 1; unit++) {
          box(x + 12, height - tall + 14 + unit * 26, 126, 17, 3, '#1a2a55');
          for (let light = 0; light < 4; light++) dot(x + 24 + light * 13, height - tall + 22.5 + unit * 26, 2.6, Math.sin(time * 3 + index * 5 + unit * 3 + light * 7) > 0.2 ? ['#5effc3', '#ffb347', '#7fb2ff'][(unit + light + 9) % 3] : '#2a3d70');
        }
      }
    }
    context.globalAlpha = look.cloud;
    const layers = [[0.09, 0.52, 460, 0], [0.2, 0.7, 640, 1], [0.34, 0.9, 820, 2]];
    for (const [depth, level, size, seed] of layers) {
      const pitch = size * 1.25;
      const offset = -(((drift * depth + time * 5 * depth) % pitch) + pitch) % pitch;
      for (let index = -1; index < width / pitch + 2; index++) {
        const cloud = clouds[(((index + seed + Math.floor((drift * depth + time * 5 * depth) / pitch)) % 3) + 3) % 3];
        context.drawImage(cloud, offset + index * pitch, height * level - size * 0.3, size, size * cloud.height / cloud.width);
      }
    }
    context.globalAlpha = 1;
    if (id === 'meadow') {
      for (const [depth, level, color, hill] of [[0.16, 0.8, '#7fb87a', 60], [0.3, 0.88, '#5f9f5c', 44]]) {
        context.fillStyle = color;
        context.beginPath();
        context.moveTo(0, height);
        for (let x = 0; x <= width + 24; x += 24) context.lineTo(x, height * level + Math.sin((x + drift * depth) * 0.006) * hill + Math.sin((x + drift * depth) * 0.013) * hill * 0.35);
        context.lineTo(width + 24, height);
        context.fill();
      }
    }
  }

  // Plain earth with a few buried stones, darker as it goes down.
  function earth(x, y, column, row, look) {
    context.fillStyle = look.soil;
    context.fillRect(x, y, tile + 0.6, tile + 0.6);
    if (row > 11) {
      const seen = context.globalAlpha;
      context.globalAlpha = seen * (row - 11) * 0.2;
      context.fillStyle = look.deep;
      context.fillRect(x, y, tile + 0.6, tile + 0.6);
      context.globalAlpha = seen;
    }
    const stone = (column * 31 + row * 17) % 11;
    if (stone < 3) box(x + 8 + stone * 9, y + 20 + stone * 5, 15 - stone * 3, 9, 4.5, look.deep);
    if (stone === 6) box(x + 20, y + 28, 11, 7, 3.5, look.top);
  }

  function ground(run, look) {
    const [from, to] = [Math.floor(camera.x / tile) - 1, Math.ceil((camera.x + width) / tile) + 1];
    for (let column = from; column <= to; column++) for (let row = 0; row < rows; row++) {
      const cell = run.level.cells.get(`${column},${row}`);
      if (!cell) continue;
      const [x, y] = [column * tile, row * tile];
      if (cell === '#') {
        const open = !run.level.cells.get(`${column},${row - 1}`) || run.level.cells.get(`${column},${row - 1}`) !== '#';
        earth(x, y, column, row, look);
        if (row === rows - 1) { context.fillStyle = look.deep; context.fillRect(x, y + tile, tile + 0.6, 400); }
        if (open) {
          box(x - 1, y - 4, tile + 2, 17, 6, look.top);
          box(x + 4, y - 2, tile - 12, 4, 2, look.bright);
          if (run.world.id === 'meadow' && (column * 7) % 5 === 0) { dot(x + 20, y - 12, 4.5, ['#ffd85b', '#fff', '#f59bb6'][column % 3]); context.fillStyle = look.top; context.fillRect(x + 19, y - 9, 2, 8); }
        }
      } else if (cell === '=') {
        const starts = run.level.cells.get(`${column - 1},${row}`) !== '=';
        const ends = run.level.cells.get(`${column + 1},${row}`) !== '=';
        const color = run.world.id === 'rain' ? '#d3dee7' : '#fff';
        dot(x + 14, y + 13, 15, color); dot(x + 34, y + 15, 17, color);
        box(x - (starts ? 7 : 0), y, tile + (starts ? 7 : 0) + (ends ? 7 : 0), 19, 9.5, color);
        box(x + 2, y + 13, tile - 4, 5, 3, '#9fc3dd66');
      } else if (cell === '^') {
        for (let spike = 0; spike < 3; spike++) shape([[x + spike * 16, y + tile], [x + 8 + spike * 16, y + 16], [x + 16 + spike * 16, y + tile]], spike % 2 ? '#e9f1f7' : '#c3d5e3');
      } else {
        const block = run.boxes.get(`${column},${row}`);
        const lift = block.bump ? Math.sin(block.bump / 0.2 * Math.PI) * 11 : 0;
        const used = cell === '!';
        box(x + 1, y + 1 - lift, tile - 2, tile - 2, 9, used ? '#8d9fb2' : '#a3591b');
        box(x + 1, y + 1 - lift, tile - 2, tile - 8, 9, used ? '#a9bacb' : '#ffc04a');
        if (!used) { context.fillStyle = '#a3591b'; context.font = '700 29px "Patch Display", sans-serif'; context.textAlign = 'center'; context.fillText('?', x + 24, y + 32 - lift); }
      }
    }
  }

  function star(x, y, radius, spin, fill) {
    context.save();
    context.translate(x, y);
    context.scale(Math.max(0.15, Math.abs(Math.cos(spin))), 1);
    context.beginPath();
    for (let point = 0; point < 10; point++) {
      const reach = point % 2 ? radius * 0.48 : radius;
      const angle = point / 10 * turn - Math.PI / 2;
      context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.lineWidth = 2.4;
    context.strokeStyle = '#a3591b';
    context.lineJoin = 'round';
    context.stroke();
    context.restore();
  }

  function eyes(x, y, way, gap = 11, angry = false) {
    for (const side of [-1, 1]) { dot(x + side * gap / 2 + way * 3, y, 4.4, '#fff'); dot(x + side * gap / 2 + way * 4.4, y + 0.6, 2.3, '#0c1830'); }
    if (!angry) return;
    context.strokeStyle = '#0c1830';
    context.lineWidth = 2.8;
    context.beginPath();
    context.moveTo(x - gap + way * 3, y - 8); context.lineTo(x - 1 + way * 3, y - 4);
    context.moveTo(x + gap + way * 3, y - 8); context.lineTo(x + 1 + way * 3, y - 4);
    context.stroke();
  }

  function foe(item, time) {
    const { x, y, type, way, clock } = item;
    context.save();
    context.translate(x + 19, y + 17);
    if (type === 'puff' || type === 'spiker') {
      const step = Math.sin(clock * 9) * 4;
      box(-11, 11 + Math.max(0, step), 9, 7, 3, '#0c1830'); box(3, 11 + Math.max(0, -step), 9, 7, 3, '#0c1830');
      if (type === 'spiker') for (let spike = -2; spike <= 2; spike++) { context.save(); context.rotate(spike * 0.5); shape([[-6, -13], [0, -31], [6, -13]], '#ff7a45'); context.restore(); }
      const color = type === 'puff' ? '#66758f' : '#3b2f58';
      dot(-11, 3, 12, color); dot(11, 3, 12, color); dot(0, -5, 15, color); box(-22, 3, 44, 12, 6, color);
      eyes(0, -1, way, 12, true);
    } else if (type === 'hopper') {
      const stretch = item.landed ? 1 : 1.18;
      context.scale(1 / stretch, stretch);
      shape([[-7, -14], [0, -29], [7, -14]], '#2f8fd0'); dot(0, 0, 18, '#2f8fd0'); dot(-6, -7, 4, '#9ed8f6');
      eyes(0, 0, way, 12);
    } else if (type === 'gull') {
      const flap = Math.sin(clock * 9) * 13;
      context.scale(way, 1);
      shape([[-3, -4], [-28, -8 - flap], [-10, 7]], '#dbe6ef'); shape([[3, -4], [16, -14 - flap], [10, 7]], '#fff');
      context.fillStyle = '#fff'; context.beginPath(); context.ellipse(0, 3, 19, 10, 0, 0, turn); context.fill();
      dot(16, -3, 8, '#fff'); shape([[22, -5], [34, 0], [22, 3]], '#ff9d3c'); dot(18, -5, 2.2, '#0c1830');
    } else {
      const spin = Math.sin(time * 60) * 17;
      box(-15, -7, 30, 20, 8, '#233863'); box(-24, -13, 48, 4, 2, '#8aa0c4'); box(-24 - spin / 2, -17, 20, 3, 2, '#cfe0ff'); box(4 + spin / 2, -17, 20, 3, 2, '#cfe0ff');
      dot(way * 4, 3, 6.5, clock > 1.9 ? '#ff5a3c' : '#ffd85b'); dot(way * 5.4, 3, 2.8, '#0c1830');
    }
    context.restore();
  }

  function boss(run) {
    const { boss: big, world, time } = { ...run, time: run.time };
    context.save();
    context.translate(big.x + big.width / 2, big.y + big.height / 2);
    if (big.spin) { context.rotate(big.spin); context.globalAlpha = Math.max(0, run.clock / 2.4); }
    if (big.safe > 0 && Math.sin(time * 40) > 0) context.globalAlpha *= 0.45;
    const way = run.player.x > big.x + big.width / 2 ? 1 : -1;
    const tired = big.mode === 'rest';
    const glare = (x, y, gap) => { context.save(); context.scale(1.9, 1.9); eyes(x / 1.9, y / 1.9, way, gap / 1.9, !tired); context.restore(); };
    if (world.id === 'meadow') {
      context.strokeStyle = '#102c49'; context.lineWidth = 3; context.beginPath(); context.moveTo(0, 50);
      for (let link = 1; link < 7; link++) context.lineTo(Math.sin(time * 5 + link) * 15, 50 + link * 16);
      context.stroke();
      for (let link = 1; link < 6; link += 2) shape([[Math.sin(time * 5 + link) * 15 - 12, 43 + link * 16], [Math.sin(time * 5 + link) * 15 + 12, 57 + link * 16], [Math.sin(time * 5 + link) * 15 + 12, 43 + link * 16], [Math.sin(time * 5 + link) * 15 - 12, 57 + link * 16]], '#ffd85b');
      shape([[0, -58], [62, -8], [0, 54], [-62, -8]], '#d9402b'); shape([[0, -58], [62, -8], [0, -8]], '#ff7a5c'); shape([[0, 54], [-62, -8], [0, -8]], '#a62d1f');
      glare(0, -10, 34);
    } else if (world.id === 'rain') {
      for (const [x, y, r] of [[-38, 8, 32], [38, 8, 32], [-14, -16, 38], [20, -14, 34], [0, 16, 36]]) dot(x, y, r, big.mode === 'rain' ? '#39455c' : '#55637c');
      box(-68, 14, 136, 30, 15, '#434f67'); glare(0, 0, 36);
      if (big.mode === 'rain') for (const x of [-34, 6, 40]) shape([[x, 40], [x - 12, 62], [x - 2, 62], [x - 9, 82], [x + 13, 55], [x + 3, 55], [x + 10, 40]], '#ffd85b');
    } else if (world.id === 'bay') {
      const flap = Math.sin(time * (tired ? 3 : 8)) * 30;
      context.scale(way, 1);
      shape([[-10, -8], [-84, -20 - flap], [-24, 26]], '#c9d6e2'); context.fillStyle = '#fff'; context.beginPath(); context.ellipse(0, 10, 54, 32, 0, 0, turn); context.fill();
      dot(34, -20, 28, '#fff'); shape([[56, -26], [92, -14], [56, -6]], '#ff9d3c'); dot(42, -24, 6, '#0c1830'); shape([[4, -40], [66, -40], [56, -54], [48, -66], [18, -66], [12, -54]], '#1c3f7a'); box(2, -44, 68, 8, 3, '#ffd85b');
      shape([[4, 0], [-30, -52 - flap], [32, 18]], '#eaf1f7');
    } else if (world.id === 'night') {
      const jolt = !calm && Math.sin(time * 23) > 0.86 ? 7 : 0;
      box(-56 + jolt, -50, 112, 100, 10, '#ff3f6e'); box(-56 - jolt, -50, 112, 100, 10, '#39d4ff88'); box(-54, -49, 108, 98, 9, '#111d3d');
      context.strokeStyle = '#5effc3'; context.lineWidth = 9; context.beginPath(); context.arc(0, -2, 25, 0, turn); context.moveTo(-26, 26); context.lineTo(26, -30); context.stroke();
      if (!tired) { box(-46, 34, 92, 7, 3, '#ff3f6e'); }
    } else {
      dot(-34, -44, 17, '#ffd85b'); dot(34, -44, 17, '#ffd85b'); box(-36, 40, 14, 18, 5, '#8f2c22'); box(22, 40, 14, 18, 5, '#8f2c22');
      dot(0, 0, 56, '#c93f2c'); dot(0, 0, 46, '#fffaf0');
      context.strokeStyle = '#102c49'; context.lineCap = 'round'; context.lineWidth = 6;
      for (const [speed, reach] of [[tired ? 0.6 : 4, 32], [tired ? 0.1 : 0.8, 21]]) { context.beginPath(); context.moveTo(0, 0); context.lineTo(Math.cos(time * speed) * reach, Math.sin(time * speed) * reach); context.stroke(); }
      glare(0, -12, 32);
    }
    context.restore();
  }

  function hero(run) {
    const { player: p } = run;
    if (p.safe > 0 && run.state !== 'down' && Math.sin(run.time * 34) > 0.3) return;
    const size = (body.height + 9) / 1249;
    const running = Math.min(1, Math.abs(p.vx) / 230);
    const stride = p.step * 0.062;
    const [near, far] = !p.grounded ? (p.gliding ? [0.5, 0.2] : p.vy < 0 ? [0.72, -0.5] : [0.32, -0.36]) : [Math.sin(stride) * 0.72 * running, -Math.sin(stride) * 0.72 * running];
    context.save();
    context.translate(p.x + p.width / 2, p.y + p.height + 1);
    if (run.state === 'down') context.rotate(run.time * 6);
    context.scale(-p.facing, 1);
    context.rotate(-running * 0.09);
    if (p.gliding) {
      context.save(); context.translate(4, -104); context.rotate(Math.sin(run.time * 3) * 0.06);
      shape([[-46, 6], [0, -20], [46, 6], [0, 0]], '#ff7a45'); shape([[0, -20], [46, 6], [0, 0]], '#ffd85b');
      context.strokeStyle = '#102c49'; context.lineWidth = 1.6; context.beginPath(); context.moveTo(-40, 5); context.lineTo(-4, 52); context.lineTo(40, 5); context.stroke();
      context.restore();
    }
    const lift = p.grounded ? Math.abs(Math.cos(stride)) * 3.4 * running : 0;
    context.translate(0, -lift);
    context.scale(size, size);
    context.translate(-215, -1249);
    const piece = ({ canvas: cut, x, y, width: w, height: h, hipX, hipY }, angle) => {
      context.save();
      context.translate(hipX, hipY);
      context.rotate(angle);
      context.drawImage(cut, x - hipX, y - hipY, w, h);
      context.restore();
    };
    piece(puppet.far, far);
    piece(puppet.near, near);
    piece(puppet.coat, Math.sin(stride * 2) * 0.025 * running);
    context.restore();
    if (p.shield) { context.strokeStyle = '#ffffffd9'; context.lineWidth = 3.5; context.fillStyle = '#bfe4ff38'; context.beginPath(); context.ellipse(p.x + 13, p.y + 33, 35, 46, 0, 0, turn); context.fill(); context.stroke(); }
  }

  function burst(kind, x, y) {
    const [count, colors, speed] = { star: [7, ['#ffd85b', '#fff'], 170], token: [22, ['#ff7a45', '#ffd85b', '#fff', '#7fb2ff'], 290], dust: [6, ['#ffffffb3'], 90], cloud: [12, ['#fff', '#c9d6e2'], 190], hurt: [10, ['#ff5a3c', '#fff'], 210] }[kind] ?? [0];
    for (let index = 0; index < count && bits.length < 220; index++) {
      const angle = Math.random() * turn;
      const push = speed * (0.4 + Math.random() * 0.8);
      bits.push({ x, y, vx: Math.cos(angle) * push, vy: Math.sin(angle) * push - speed * 0.5, life: 0.45 + Math.random() * 0.4, size: 3 + Math.random() * 5, color: colors[index % colors.length] });
    }
    if (kind === 'hurt' || kind === 'token') camera.shake = calm ? 0 : 0.28;
  }

  function draw(run, dt) {
    const look = looks[run.world.id];
    const { player: p, level } = run;
    const locked = run.boss;
    const aim = locked ? (level.arena.from + level.arena.to + 1) / 2 * tile - width / 2 : p.x + p.vx * 0.42 + p.facing * 50 - width * 0.42;
    const wantX = Math.max(0, Math.min(level.width * tile - width, locked && width < 24 * tile ? p.x - width / 2 : aim));
    const wantY = Math.min(rows * tile - height, Math.min(0, p.y - 170));
    const ease = camera.ready ? 1 - Math.exp(-dt * 5.5) : 1;
    camera.x += (wantX - camera.x) * ease;
    camera.y += (wantY - camera.y) * ease * 0.8;
    camera.ready = true;
    camera.shake = Math.max(0, camera.shake - dt);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    backdrop(run, look);
    const jolt = camera.shake * 26;
    context.translate(-camera.x + (Math.random() - 0.5) * jolt, -camera.y + (Math.random() - 0.5) * jolt);
    const near = (item) => item.x > camera.x - 160 && item.x < camera.x + width + 160;

    for (const laser of run.lasers) if (near(laser)) {
      const on = laserOn(laser, run.time);
      const soon = !on && laserOn(laser, run.time + 0.5);
      box(laser.x + 10, laser.y - 8, 28, 12, 4, '#8aa0c4'); box(laser.x + 10, laser.y + laser.height * tile - 6, 28, 8, 3, '#8aa0c4');
      if (on) { box(laser.x + 14, laser.y, 20, laser.height * tile, 9, '#ff3f6e55'); box(laser.x + 20, laser.y, 8, laser.height * tile, 4, '#fff'); }
      else if (soon) box(laser.x + 22, laser.y, 4, laser.height * tile, 2, '#ff3f6e80');
    }
    for (const lift of run.lifts) if (near(lift)) {
      box(lift.x, lift.y, lift.width, 18, 9, '#fffaf0'); box(lift.x, lift.y + 10, lift.width, 8, 4, '#c93f2c');
      for (const end of [14, lift.width - 14]) { context.save(); context.translate(lift.x + end, lift.y + 25); context.rotate(run.time * 9); box(-12, -2, 24, 4, 2, '#8aa0c4'); context.restore(); }
    }
    ground(run, look);
    for (const spring of run.springs) if (near(spring)) {
      const top = spring.y + 24 + spring.squash * 13;
      context.strokeStyle = '#8aa0c4'; context.lineWidth = 4; context.beginPath();
      for (let coil = 0; coil < 5; coil++) context.lineTo(spring.x + (coil % 2 ? 34 : 14), top + 6 + (spring.y + tile - top - 6) * coil / 4);
      context.stroke(); box(spring.x + 5, top - 4, 38, 11, 5, '#ff7a45');
    }
    for (const flag of run.flags) if (near(flag)) {
      box(flag.x + 22, flag.y - 112, 5, 112, 2, '#fff');
      const wave = Math.sin(run.time * 4) * 4;
      shape([[flag.x + 27, flag.y - 110], [flag.x + 68, flag.y - 95 + wave], [flag.x + 27, flag.y - 78]], flag.up ? '#ff7a45' : '#8aa0c4');
    }
    for (const item of run.collectables) if (near(item)) {
      const bob = Math.sin(run.time * 3 + item.x) * 4;
      if (item.kind === 'star') star(item.x + 14, item.y + 14 + bob, 14, run.time * 2.6 + item.x, '#ffd85b');
      else {
        dot(item.x + 14, item.y + 12 + bob, 38, '#ffd85b40');
        box(item.x - 15, item.y - 9 + bob, 58, 42, 7, '#fff');
        const cover = covers.get(item.slug);
        if (cover) context.drawImage(cover, 0, 0, cover.width, Math.min(cover.height, cover.width * 0.68), item.x - 12, item.y - 6 + bob, 52, 36);
      }
    }
    for (const drop of run.drops) {
      dot(drop.x + 15, drop.y + 15, 19, '#fff');
      if (drop.kind === 'shield') { dot(drop.x + 11, drop.y + 17, 7, '#7dbdea'); dot(drop.x + 19, drop.y + 14, 9, '#7dbdea'); }
      else if (drop.kind === 'kite') shape([[drop.x + 15, drop.y + 3], [drop.x + 27, drop.y + 14], [drop.x + 15, drop.y + 28], [drop.x + 3, drop.y + 14]], '#ff7a45');
      else shape([[drop.x + 3, drop.y + 15], [drop.x + 28, drop.y + 5], [drop.x + 18, drop.y + 25], [drop.x + 14, drop.y + 17]], '#2f8fd0');
    }
    for (const item of run.foes) if (near(item)) foe(item, run.time);
    if (run.boss) boss(run);
    for (const warning of run.warnings) {
      if (warning.life > 0.26) box(warning.x, 0, warning.width, 12 * tile, 0, `rgb(255 216 91 / ${0.12 + 0.12 * Math.sin(run.time * 26)})`);
      else { box(warning.x + 8, -200, warning.width - 16, 12 * tile + 200, 6, '#fff3bd'); box(warning.x + 20, -200, warning.width - 40, 12 * tile + 200, 4, '#fff'); }
    }
    for (const wave of run.waves) { dot(wave.x + 17, wave.y + 20, 16, '#fff'); dot(wave.x + 17, wave.y + 20, 10, '#7fb2ff'); }
    for (const bolt of run.bolts) { dot(bolt.x + bolt.width / 2, bolt.y + bolt.height / 2, bolt.width / 2 + 4, '#ff5a3c66'); dot(bolt.x + bolt.width / 2, bolt.y + bolt.height / 2, bolt.width / 2, '#ffd85b'); }
    for (const shot of run.shots) { const way = Math.sign(shot.vx); const [x, y] = [shot.x + 12, shot.y + 6]; shape([[x - way * 15, y - 8], [x + way * 18, y], [x - way * 15, y + 6], [x - way * 8, y + 1]], '#fff'); }
    hero(run);

    // Hidden rooms sit behind a painted wall until you walk in.
    for (const veil of run.veils) {
      const inside = p.x + p.width > veil.x && p.x < veil.x + veil.width * tile && p.y + p.height > veil.y && p.y < veil.y + veil.height * tile;
      veil.shown = (veil.shown ?? 1) + ((inside ? 0.12 : 1) - (veil.shown ?? 1)) * 0.13;
      context.globalAlpha = veil.shown;
      for (let column = 0; column < veil.width; column++) for (let row = 0; row < veil.height; row++) earth(veil.x + column * tile, veil.y + row * tile, column + veil.column, row + veil.row, look);
      box(veil.x + 8, veil.y + veil.height * tile - 62, 7, 24, 3, look.bright);
      context.globalAlpha = 1;
    }
    for (const bit of bits) {
      bit.life -= dt; bit.vy += 520 * dt; bit.x += bit.vx * dt; bit.y += bit.vy * dt;
      context.globalAlpha = Math.max(0, Math.min(1, bit.life * 3));
      dot(bit.x, bit.y, bit.size, bit.color);
    }
    context.globalAlpha = 1;
    for (let index = bits.length - 1; index >= 0; index--) if (bits[index].life <= 0) bits.splice(index, 1);
    if (run.world.id === 'rain') {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.strokeStyle = '#e6f1f980'; context.lineWidth = 1.7; context.beginPath();
      const lean = Math.sin(run.time * 0.55) * 26;
      for (let index = 0; index < 130; index++) {
        const x = ((index * 89.7 + run.time * lean * 9 - camera.x * 0.5) % (width + 60) + width + 60) % (width + 60) - 30;
        const y = (index * 53.1 + run.time * 900) % (height + 40) - 20;
        context.moveTo(x, y); context.lineTo(x + lean * 0.5, y + 22);
      }
      context.stroke();
    }
  }

  resize();
  return { draw, burst, resize, reset() { camera.ready = false; bits.length = 0; }, dispose() { bits.length = 0; } };
}
