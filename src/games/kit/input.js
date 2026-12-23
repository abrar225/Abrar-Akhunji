/** Keyboard, touch and pointer all end up as the same named actions. */
export function createInput(keys) {
  const actions = new Map(Object.entries(keys).flatMap(([action, codes]) => codes.map(code => [code, action])));
  const held = new Map();
  const fresh = new Set();
  const look = { x: 0, y: 0 };
  const stick = { x: 0, y: 0 };
  let enabled = false;

  function set(action, source, down) {
    const sources = held.get(action) ?? new Set();
    if (down && !sources.size) fresh.add(action);
    if (down) sources.add(source);
    else sources.delete(source);
    held.set(action, sources);
  }

  function release() {
    held.clear();
    fresh.clear();
    look.x = look.y = stick.x = stick.y = 0;
  }

  function onKey(event) {
    const action = actions.get(event.code);
    if (!enabled || !action || event.metaKey || event.target.closest?.('input, select, textarea')) return;
    // A focused button in the game's own panel still answers to Enter and Space.
    if ((event.code === 'Enter' || event.code === 'Space') && event.target.closest?.('.play-hud button')) return;
    event.preventDefault();
    if (!event.repeat || event.type === 'keyup') set(action, event.code, event.type === 'keydown');
  }

  // The game's window keeps its keys from the page, so they are read on the way in.
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('blur', release);
  return {
    look, stick, set, release,
    enable(value) { enabled = value; release(); },
    down: action => Boolean(held.get(action)?.size),
    /** True once per press. */
    take: action => fresh.delete(action),
    axis: (less, more) => Number(Boolean(held.get(more)?.size)) - Number(Boolean(held.get(less)?.size)),
    dispose() {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', release);
    },
  };
}
