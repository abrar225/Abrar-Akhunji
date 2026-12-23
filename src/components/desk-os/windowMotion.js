const springs = new Map();

/** A real spring, sampled into a CSS easing so the browser can run it without script. */
function spring(stiffness, damping) {
  const key = `${stiffness}/${damping}`;
  if (springs.has(key)) return springs.get(key);
  const step = 1 / 240;
  const points = [0];
  let place = 0;
  let speed = 0;
  let time = 0;
  while (time < 1.6) {
    speed += (stiffness * (1 - place) - damping * speed) * step;
    place += speed * step;
    time += step;
    points.push(place);
    if (Math.abs(1 - place) < 0.0015 && Math.abs(speed) < 0.02) break;
  }
  const shown = Array.from({ length: 41 }, (_, index) => points[Math.round((index / 40) * (points.length - 1))]);
  shown[40] = 1;
  const supported = typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)');
  const result = {
    duration: Math.round(time * 1000),
    easing: supported ? `linear(${shown.map((value) => value.toFixed(4)).join(', ')})` : 'cubic-bezier(.2, 1.1, .3, 1)',
  };
  springs.set(key, result);
  return result;
}

export const settle = () => spring(330, 27);
const arrive = () => spring(250, 23);

const moveTo = (from, to) =>
  `translate(${(from.x - to.x).toFixed(1)}px, ${(from.y - to.y).toFixed(1)}px) scale(${(from.width / to.width).toFixed(4)}, ${(from.height / to.height).toFixed(4)})`;

/** Where an app's icon stands on the dock. */
function berth(appId) {
  const { x, y, width, height } = document.querySelector(`.gg-dock [data-app-id="${appId}"] .gg-icon`).getBoundingClientRect();
  return { x, y, width, height };
}

/** Lets a window travel from where it was to where it now is. */
export function travel(node, from, to) {
  return node.animate([{ transform: moveTo(from, to), transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], settle());
}

/** A window rises out of its dock icon, narrow at first, then opens like a sail. */
export function rise(node, appId, rect) {
  const icon = berth(appId);
  const middle = {
    x: icon.x + (rect.x - icon.x) * 0.55 + rect.width * 0.22,
    y: icon.y + (rect.y - icon.y) * 0.62,
    width: rect.width * 0.56,
    height: rect.height * 0.74,
  };
  const { duration, easing } = arrive();
  node.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1 }], { duration: duration * 0.7 });
  return node.animate(
    [
      { transform: moveTo(icon, rect), transformOrigin: '0 0', easing: 'cubic-bezier(.45, 0, .7, .6)' },
      { transform: moveTo(middle, rect), transformOrigin: '0 0', offset: 0.2, easing },
      { transform: 'none', transformOrigin: '0 0' },
    ],
    { duration: duration * 1.12 },
  );
}

/** The way back: the lower edge gathers first and the window is drawn into its icon. */
export function sink(node, appId, rect) {
  const icon = berth(appId);
  const gathered = {
    x: rect.x + (icon.x - rect.x) * 0.36 + rect.width * 0.17,
    y: rect.y + (icon.y - rect.y) * 0.3,
    width: rect.width * 0.62,
    height: rect.height * 0.8,
  };
  node.animate([{ opacity: 1 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
  return node.animate(
    [
      { transform: 'none', transformOrigin: '0 0', easing: 'cubic-bezier(.5, 0, .8, .5)' },
      { transform: moveTo(gathered, rect), transformOrigin: '0 0', offset: 0.46, easing: 'cubic-bezier(.3, .3, .4, 1)' },
      { transform: moveTo(icon, rect), transformOrigin: '0 0' },
    ],
    { duration: 400, fill: 'forwards' },
  );
}

/** Closing lets the window go into the fog. */
export function vanish(node) {
  return node.animate(
    [
      { opacity: 1, transform: 'none', filter: 'blur(0)' },
      { opacity: 0, transform: 'translateY(-14px) scale(.955)', filter: 'blur(9px)' },
    ],
    { duration: 210, easing: 'cubic-bezier(.4, 0, .9, .5)', fill: 'forwards' },
  );
}
