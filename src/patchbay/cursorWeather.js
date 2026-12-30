import { cloudPath } from './skyContent';

const tau = Math.PI * 2;
const petals = { spring: '#f59bb6', summer: '#ffd85b', autumn: '#d9743a', winter: '#ffffff' };
const plain = { sun: .72, glow: .3, rays: .45, cloud: 0, storm: 0, wind: 0, fog: 0, rainbow: 0 };

/** What the weather beside the pointer does for each mood. */
const looks = {
  calm: plain,
  curious: { ...plain, sun: 1, glow: 1, rays: 1 },
  playful: { ...plain, sun: .82, glow: .5, rays: .55, wind: 1 },
  unsure: { ...plain, sun: .8, glow: .25, rays: .3, cloud: 1 },
  lost: { ...plain, sun: .6, glow: .6, rays: 0, fog: 1 },
  frustrated: { ...plain, sun: .35, glow: 0, rays: 0, cloud: 1, storm: 1 },
  reading: { ...plain, sun: .4, glow: 0, rays: 0 },
  asleep: { ...plain, sun: .4, glow: 0, rays: 0 },
};

const weatherSize = 136;

/** Two small copies of the site's own cloud photograph, one fair and one stormy. */
function cloudSprites() {
  const sprites = {};
  const photo = new Image();
  photo.decoding = 'async';
  photo.onload = () => {
    for (const [name, tint] of [['fair', null], ['storm', '#3d5270']]) {
      const sprite = document.createElement('canvas');
      sprite.width = 132;
      sprite.height = 88;
      const context = sprite.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(photo, 92, 66, 400, 266, 0, 0, 132, 88);
      if (tint) {
        context.globalCompositeOperation = 'source-atop';
        context.globalAlpha = .72;
        context.fillStyle = tint;
        context.fillRect(0, 0, 132, 88);
      }
      sprites[name] = sprite;
    }
  };
  photo.src = cloudPath('puff');
  return sprites;
}

export function createWeather(canvas) {
  const context = canvas.getContext('2d');
  const ratio = Math.min(2, Math.max(1, devicePixelRatio || 1));
  canvas.width = canvas.height = weatherSize * ratio;
  const clouds = cloudSprites();
  const now = { ...plain, sun: 0 };
  let clock = 0;
  let spin = 0;
  let stormClock = 0;
  let clearing = 0;
  let before = 'calm';

  function drawGlow(night) {
    const radius = 17 + now.glow * 21;
    const glow = context.createRadialGradient(0, 0, 4, 0, 0, radius);
    glow.addColorStop(0, night ? '#cfe5ffb0' : '#ffe58ac0');
    glow.addColorStop(1, night ? '#cfe5ff00' : '#ffe58a00');
    context.globalAlpha = Math.min(1, .3 + now.glow * .7) * Math.min(1, now.sun * 1.3);
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, radius, 0, tau);
    context.fill();
    context.globalAlpha = 1;
  }

  function drawSun() {
    const radius = 11.5 * now.sun;
    context.lineCap = 'round';
    context.globalAlpha = Math.min(1, now.rays * 1.7);
    for (const [color, width] of [['#8a4b0a70', 3.6], ['#ffd44d', 2.3]]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      for (let index = 0; index < 8; index++) {
        const angle = spin + index / 8 * tau;
        const from = radius + 3.4;
        const to = from + 1.4 + now.rays * (index % 2 ? 3.2 : 5.4) * (1 + Math.sin(clock * 2.6 + index) * .14);
        context.moveTo(Math.cos(angle) * from, Math.sin(angle) * from);
        context.lineTo(Math.cos(angle) * to, Math.sin(angle) * to);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
    const face = context.createRadialGradient(-radius * .35, -radius * .4, 0, 0, 0, radius);
    face.addColorStop(0, '#fff6cf');
    face.addColorStop(.55, '#ffd95e');
    face.addColorStop(1, '#f4a72e');
    context.fillStyle = face;
    context.strokeStyle = '#8a4b0a80';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(0, 0, radius, 0, tau);
    context.fill();
    context.stroke();
  }

  function drawMoon() {
    const radius = 11.5 * now.sun;
    const face = context.createRadialGradient(-radius * .3, -radius * .4, 0, 0, 0, radius);
    face.addColorStop(0, '#ffffff');
    face.addColorStop(1, '#c7dcf6');
    context.fillStyle = face;
    context.beginPath();
    context.arc(0, 0, radius, 0, tau);
    context.fill();
    // Curiosity turns the crescent into a full moon.
    context.save();
    context.clip();
    context.fillStyle = '#1b3157d9';
    context.beginPath();
    context.arc(radius * (.55 + now.glow * 1.7), -radius * .3, radius * .96, 0, tau);
    context.fill();
    context.restore();
    context.fillStyle = '#f3f8ff';
    for (let index = 0; index < 5; index++) {
      const angle = spin * .6 + index / 5 * tau;
      const twinkle = Math.max(0, Math.sin(clock * 3 + index * 2.1)) * now.rays;
      const distance = radius + 9 + index % 2 * 6;
      const reach = 3.6 * twinkle;
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance;
      context.beginPath();
      context.moveTo(x, y - reach);
      context.quadraticCurveTo(x, y, x + reach, y);
      context.quadraticCurveTo(x, y, x, y + reach);
      context.quadraticCurveTo(x, y, x - reach, y);
      context.quadraticCurveTo(x, y, x, y - reach);
      context.fill();
    }
  }

  function drawWind(season) {
    context.lineCap = 'round';
    for (let index = 0; index < 3; index++) {
      const angle = clock * (4.4 + index * .5) + index * 2.1;
      const radius = 20 + index * 6;
      for (const [color, width] of [['#1f4a7566', 3.4], ['#f7fbff', 2]]) {
        context.globalAlpha = now.wind;
        context.strokeStyle = color;
        context.lineWidth = width;
        context.beginPath();
        context.ellipse(0, 0, radius, radius * .72, -.35, angle, angle + 1.5 * now.wind);
        context.stroke();
      }
      const lead = angle + 1.5 * now.wind + .38;
      const x = Math.cos(lead) * radius;
      const y = Math.sin(lead) * radius * .72;
      context.save();
      context.rotate(-.35);
      context.translate(x, y);
      context.rotate(clock * 5 + index);
      context.fillStyle = petals[season] ?? petals.spring;
      context.strokeStyle = '#1f4a7580';
      context.lineWidth = .7;
      context.beginPath();
      if (season === 'winter') context.arc(0, 0, 2.6, 0, tau);
      else context.ellipse(0, 0, 4.4, 2.3, 0, 0, tau);
      context.fill();
      context.stroke();
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function drawCloud() {
    if (!clouds.fair) return;
    const shiver = now.storm * Math.sin(clock * 46) * 1.1;
    const drift = Math.sin(clock * 1.5) * 9 * (1 - now.storm);
    const width = 48 + now.storm * 9;
    const height = width * 2 / 3;
    const x = 3 + drift + shiver - width / 2 + (1 - now.cloud) * 18;
    const y = 6 - height / 2 - now.storm * 5;
    context.save();
    context.shadowColor = '#17355a70';
    context.shadowBlur = 5 * ratio;
    context.shadowOffsetY = 2 * ratio;
    context.globalAlpha = now.cloud;
    context.drawImage(clouds.fair, x, y, width, height);
    context.shadowColor = 'transparent';
    context.globalAlpha = now.cloud * now.storm;
    context.drawImage(clouds.storm, x, y, width, height);
    context.restore();
  }

  function drawStorm() {
    context.lineCap = 'round';
    context.globalAlpha = now.storm * .85;
    for (const [color, width] of [['#17355a80', 2.8], ['#bfe1ff', 1.5]]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      for (let index = 0; index < 5; index++) {
        const fall = (clock * 1.9 + index * .37) % 1;
        const x = -17 + index * 8.4 - fall * 3;
        const y = 15 + fall * 16;
        context.moveTo(x, y);
        context.lineTo(x - 1.4, y + 5);
      }
      context.stroke();
    }
    // Two flashes as the storm arrives, not a strobe that keeps going.
    if (before === 'frustrated' && (stormClock < .24 || (stormClock > .5 && stormClock < .82))) {
      context.globalAlpha = now.storm;
      context.fillStyle = '#ffe27a';
      context.strokeStyle = '#7a4a08';
      context.lineWidth = 1;
      context.lineJoin = 'round';
      context.beginPath();
      [[3, 7], [-6, 22], [0, 21], [-4, 35], [9, 16], [3, 17], [8, 7]].forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.closePath();
      context.fill();
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawFog(night, bearing) {
    if (bearing !== null) {
      // The fog parts in the direction of the menu.
      context.save();
      context.rotate(bearing);
      const beam = context.createLinearGradient(8, 0, 62, 0);
      beam.addColorStop(0, night ? '#e4f1ffd0' : '#ffe27ae0');
      beam.addColorStop(1, night ? '#e4f1ff00' : '#ffe27a00');
      context.globalAlpha = now.fog * (.78 + Math.sin(clock * 3) * .2);
      context.fillStyle = beam;
      context.beginPath();
      context.moveTo(6, -3);
      context.lineTo(62, -10);
      context.lineTo(62, 10);
      context.lineTo(6, 3);
      context.closePath();
      context.fill();
      context.restore();
    }
    if (!clouds.fair) return;
    context.save();
    context.shadowColor = '#3d5f8480';
    context.shadowBlur = 4 * ratio;
    for (const [y, width, offset] of [[-11, 46, 0], [10, 50, 4], [0, 66, 2]]) {
      const x = Math.sin(clock * 1.1 + offset) * 8;
      context.globalAlpha = now.fog * .9;
      context.drawImage(clouds.fair, x - width / 2, y - 8, width, 17);
    }
    context.restore();
  }

  function drawRainbow() {
    context.lineWidth = 2.4;
    ['#f0736b', '#ffd34d', '#7fcf8f', '#5c9df2'].forEach((color, index) => {
      context.globalAlpha = now.rainbow * .92;
      context.strokeStyle = color;
      context.beginPath();
      context.arc(0, 6, 29 - index * 2.5, Math.PI * 1.06, Math.PI * (1.06 + .88 * Math.min(1, clearing * 2.4)));
      context.stroke();
    });
    context.globalAlpha = 1;
  }

  /** Paints one frame. `bearing` is the angle to the menu, `lean` and `stretch` come from the pointer's speed. */
  function draw({ mood, dt, night, season, bearing = null, lean = 0, stretch = 0 }) {
    clock += dt;
    spin += dt * (.25 + now.glow * .7 + now.wind * 2.4);
    stormClock = before === 'frustrated' ? stormClock + dt : 0;
    if (before === 'frustrated' && mood !== 'frustrated') clearing = .001;
    before = mood;
    if (clearing) clearing += dt;
    if (clearing > 2.2 || mood === 'frustrated') clearing = 0;

    const look = looks[mood] ?? plain;
    for (const name of Object.keys(now)) {
      const target = name === 'rainbow' ? Number(clearing > 0 && clearing < 1.7) : look[name];
      now[name] += (target - now[name]) * (1 - Math.exp(-dt * (name === 'storm' ? 11 : 7)));
    }

    context.setTransform(ratio, 0, 0, ratio, canvas.width / 2, canvas.height / 2);
    context.clearRect(-weatherSize / 2, -weatherSize / 2, weatherSize, weatherSize);
    context.translate(0, Math.sin(clock * 1.9) * 1.6);
    if (stretch > .01) {
      context.rotate(lean);
      context.scale(1 + stretch * .22, 1 - stretch * .14);
      context.rotate(-lean);
    }
    drawGlow(night);
    if (now.rainbow > .02) drawRainbow();
    if (night) drawMoon();
    else drawSun();
    if (now.wind > .02) drawWind(season);
    if (now.fog > .02) drawFog(night, bearing);
    if (now.storm > .02) drawStorm();
    if (now.cloud > .02) drawCloud();
  }

  return { draw };
}
