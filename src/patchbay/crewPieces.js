const names = [
  'Cirrus', 'Nimbus', 'Stratus', 'Cumulus', 'Zephyr', 'Mistral',
  'Sirocco', 'Chinook', 'Bora', 'Gale', 'Squall', 'Monsoon',
];

export const crewSwatches = [
  ['var(--patch-cobalt)', '#fff'],
  ['#a8321a', '#fff'],
  ['var(--patch-pink)', '#102b46'],
];

export function crewSwatch(name) {
  return crewSwatches[names.indexOf(name) % crewSwatches.length] ?? crewSwatches[0];
}

export const clamp = (min, value, max) => Math.min(max, Math.max(min, value));

export function crewAgents(layer) {
  return names.map((name, index) => {
    const agent = document.createElement('div');
    const [color, ink] = crewSwatch(name);
    agent.className = 'crew-agent';
    agent.hidden = true;
    agent.style.display = 'none';
    agent.style.setProperty('--crew-agent-color', color);
    agent.style.setProperty('--crew-agent-text', ink);
    agent.innerHTML = '<svg viewBox="0 0 22 26" width="22" height="26" focusable="false"><path d="M2 1.5 19.5 15l-7.9 1.1 3.4 6.5-3.2 1.8-3.6-6.6L3 23Z" fill="var(--crew-agent-color)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    const tag = document.createElement('span');
    tag.className = 'crew-agent-tag';
    tag.textContent = name;
    agent.append(tag);
    layer.append(agent);
    return { name, index, color, element: agent, x: 0, y: 0, busy: false, visible: false };
  });
}

export function crewBlockMark() {
  const element = document.createElement('div');
  element.setAttribute('aria-hidden', 'true');
  element.className = 'crew-mark';
  const size = document.createElement('span');
  size.className = 'crew-mark-size';
  element.append(size);
  return { element, size };
}

export function drawCrewMark(mark, width, height) {
  const w = Math.round(width);
  const h = Math.round(height);
  if (mark.width === w && mark.height === h) return;
  mark.width = w;
  mark.height = h;
  mark.element.style.setProperty('--crew-mark-w', `${w}px`);
  mark.element.style.setProperty('--crew-mark-h', `${h}px`);
  mark.size.textContent = `${w} × ${h}`;
}

export function crewBlockRough(code) {
  const element = document.createElement('div');
  element.setAttribute('aria-hidden', 'true');
  element.className = 'crew-rough';
  for (const corner of ['tl', 'tr', 'bl', 'br']) {
    const handle = document.createElement('i');
    handle.className = 'crew-handle';
    handle.dataset.corner = corner;
    element.append(handle);
  }
  const tooltip = document.createElement('code');
  tooltip.className = 'crew-code';
  tooltip.textContent = code.length > 44 ? `${code.slice(0, 41)}…` : code;
  element.append(tooltip);
  return element;
}

export function measureCrewTyping(element, left, top) {
  const realText = element.querySelector(':scope > [data-crew-text]') ?? element;
  const text = [...realText.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
  if (!text?.textContent) return null;

  const origin = element.getBoundingClientRect();
  const range = document.createRange();
  const stops = [];
  let offset = 0;
  for (const character of text.textContent) {
    range.setStart(text, offset);
    offset += character.length;
    range.setEnd(text, offset);
    const rect = range.getBoundingClientRect();
    const height = rect.height * .77;
    stops.push({
      x: rect.right - origin.left,
      top: rect.top - origin.top,
      bottom: rect.bottom - origin.top,
      caret: rect.bottom - origin.top - height,
      height,
    });
  }
  return { source: text.textContent, stops, x: origin.left - left, y: origin.top - top };
}

export function crewTyping(element, agent) {
  const overlay = document.createElement('span');
  overlay.className = 'crew-typed-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.clipPath = 'inset(0 100% 0 0)';
  const caret = document.createElement('span');
  caret.className = 'crew-type-caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.style.setProperty('--crew-agent-color', agent.color);
  caret.style.opacity = '0';
  element.dataset.crewTyping = '';
  element.append(overlay, caret);
  return { element, overlay, caret, count: -1 };
}

export function drawCrewTyping(typing, geometry, count, agent) {
  if (!geometry || !count) return;
  const stop = geometry.stops[Math.min(count, geometry.stops.length) - 1];
  if (typing.count !== count || typing.geometry !== geometry) {
    typing.count = count;
    typing.geometry = geometry;
    typing.overlay.textContent = geometry.source;
    // Preserve the final line breaks and show only the text to the left of the current caret.
    const { x, top, bottom } = stop;
    typing.overlay.style.clipPath = `polygon(-12px -20px,110% -20px,110% ${top}px,${x}px ${top}px,${x}px ${bottom}px,-12px ${bottom}px)`;
    typing.caret.style.height = `${stop.height}px`;
    typing.caret.style.transform = `translate3d(${x}px,${stop.caret}px,0)`;
    typing.caret.style.opacity = '1';
  }
  agent.x = geometry.x + stop.x;
  agent.y = geometry.y + stop.bottom;
}

export function clearCrewTyping(typing) {
  if (!typing) return;
  delete typing.element.dataset.crewTyping;
  typing.overlay.remove();
  typing.caret.remove();
}
