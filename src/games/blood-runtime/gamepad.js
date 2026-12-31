/** Reads the first connected gamepad. Standard mapping: sticks as axes, buttons by index. */
export function createGamepad() {
  const before = new Set();
  let pad = null;
  const dead = (value) => (Math.abs(value) < 0.16 ? 0 : (value - Math.sign(value) * 0.16) / 0.84);
  return {
    /** Call once per simulation step. Returns false when nothing is plugged in. */
    poll() {
      before.clear();
      pad?.buttons.forEach((button, index) => { if (button.pressed) before.add(index); });
      pad = navigator.getGamepads ? [...navigator.getGamepads()].find((entry) => entry?.connected && entry.mapping === 'standard') ?? null : null;
      return Boolean(pad);
    },
    axis: (index) => dead(pad?.axes[index] ?? 0),
    value: (index) => pad?.buttons[index]?.value ?? 0,
    down: (index) => Boolean(pad?.buttons[index]?.pressed),
    take: (index) => Boolean(pad?.buttons[index]?.pressed) && !before.has(index),
  };
}
