import { drawSheet, flatAxes, foldSheet, foldsAt, mixAxes, planeAxes, projectSheet, sheetHeight } from './paperPlane';

const mix = (from, to, amount) => from + (to - from) * amount;
const clamp = value => Math.min(1, Math.max(0, value));
const smooth = value => value * value * (3 - 2 * value);
const foldTime = 1.7;
const leaveTime = 1.7;
const returnTime = 1.1;

/**
 * Folds the letter on the page into a plane, circles while it is being delivered,
 * then either flies it away or unfolds it back onto the page.
 */
export function flyLetter({ canvas, letter }) {
  const context = canvas.getContext('2d');
  const box = letter.getBoundingClientRect();
  const width = innerWidth;
  const height = innerHeight;
  const ratio = Math.min(devicePixelRatio || 1, 1.75);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.hidden = false;

  const from = { x: box.left + box.width / 2, y: box.top + box.height / 2, sx: box.width / 2, sy: box.height / sheetHeight };
  const size = width < 700 ? 42 : 62;
  const hover = { x: Math.min(width - 110, Math.max(110, from.x)), y: height * .5 };
  const trail = [];
  let phase = 'fold';
  let began = performance.now();
  let next = null;
  let frame = 0;
  let last = { ...hover };
  let angle = -.5;
  let settle;
  const done = new Promise(resolve => { settle = resolve; });

  function sheet(progress, place, axes, sx, sy) {
    context.save();
    context.translate(place.x, place.y);
    drawSheet(context, projectSheet(foldSheet(foldsAt(progress)), axes, sx, sy), {
      strokeAlpha: clamp(1 - progress * 1.4), line: progress > .04 ? 1.4 : 0,
    });
    context.restore();
  }

  function contrail(now) {
    context.lineCap = 'round';
    for (let index = 1; index < trail.length; index++) {
      const age = clamp((now - trail[index].at) / 1300);
      context.globalAlpha = (1 - age) * .9;
      context.strokeStyle = '#fff';
      context.lineWidth = 3 + age * 9;
      context.beginPath();
      context.moveTo(trail[index - 1].x, trail[index - 1].y);
      context.lineTo(trail[index].x, trail[index].y);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function circle(time) {
    return { x: hover.x + Math.sin(time * 1.9) * 62, y: hover.y + Math.sin(time * 3.8) * 20 };
  }

  function go(name, now) {
    phase = name;
    began = now;
  }

  function paint(now) {
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const time = (now - began) / 1000;

    if (phase === 'fold' || phase === 'return') {
      const part = phase === 'fold' ? clamp(time / foldTime) : 1 - clamp(time / returnTime);
      const lift = smooth(clamp(part * 1.35));
      const place = { x: mix(from.x, hover.x, lift), y: mix(from.y, hover.y, lift) - Math.sin(lift * Math.PI) * 34 };
      const axes = mixAxes(flatAxes, planeAxes(.8, -.6, .34, .6), smooth(clamp((part - .1) / .9)));
      sheet(part, place, axes, mix(from.sx, size, lift), mix(from.sy, size, lift));
      last = place;
      angle = Math.atan2(-.6, .8);
      if (phase === 'fold' && part >= 1) go('circle', now);
      if (phase === 'return' && part <= 0) return finish('returned');
    } else {
      let place;
      if (phase === 'circle') {
        const ease = smooth(clamp(time / .7));
        const target = circle(time);
        place = { x: mix(hover.x, target.x, ease), y: mix(hover.y, target.y, ease) };
        if (next && time > .35) {
          hover.x = place.x;
          hover.y = place.y;
          go(next, now);
        }
      } else {
        // A short dip for speed, then up and out past the corner.
        const part = clamp(time / leaveTime);
        const rush = part * part * (1.6 - .6 * part);
        const outX = width + 260;
        const outY = -240;
        const dip = { x: hover.x + (outX - hover.x) * .18, y: hover.y + 190 };
        const inverse = 1 - rush;
        place = {
          x: inverse * inverse * hover.x + 2 * inverse * rush * dip.x + rush * rush * outX,
          y: inverse * inverse * hover.y + 2 * inverse * rush * dip.y + rush * rush * outY,
        };
        trail.push({ ...place, at: now });
        if (part >= 1) return finish('sent');
      }
      const dx = place.x - last.x;
      const dy = place.y - last.y;
      const speed = Math.hypot(dx, dy);
      const turn = speed > .4 ? Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle)) * .16 : 0;
      angle += turn;
      contrail(now);
      sheet(1, place, planeAxes(Math.cos(angle), Math.sin(angle), Math.max(-1, Math.min(1, -turn * 9)) + .25, .62), size, size);
      last = place;
    }
    frame = requestAnimationFrame(paint);
  }

  function finish(result) {
    cancelAnimationFrame(frame);
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
    settle(result);
  }

  frame = requestAnimationFrame(paint);
  return {
    leave() { next = 'leave'; return done; },
    comeBack() { next = 'return'; return done; },
    stop() { finish('stopped'); },
  };
}
