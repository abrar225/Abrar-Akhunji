/**
 * Development only: open any page with ?mood-lab. Shows the live reading, and records short tasks done by real people.
 * `node scripts/score-moods.mjs <folder>` then says how often the cursor was right.
 */
const tasks = [
  ['calm', 'Look around as you normally would, for one minute.'],
  ['curious', 'Pick the project you like most, and look at each one first.'],
  ['playful', 'Play with the pointer over empty sky.'],
  ['unsure', 'Point at a link you are not sure about. Do not press it.'],
  ['lost', 'Scroll to find the word “submarine”. It is not here.'],
  ['frustrated', 'Press the sky until it opens. It will not open.'],
];
const style = `position:fixed;left:16px;bottom:16px;z-index:104;width:290px;padding:16px;border-radius:14px;background:#f7fbff;
  color:#102c49;box-shadow:0 12px 34px #0f2c4a45;font:600 14px/1.4 var(--patch-body)`;

export function mountMoodLab() {
  const panel = document.createElement('dialog');
  panel.style.cssText = style;
  panel.setAttribute('aria-label', 'Mood lab');
  panel.innerHTML = `<label>Person <input name="person" value="1" style="width:5em;border-bottom:1px solid"></label>
    <select name="task" aria-label="Task" style="display:block;margin:8px 0">${tasks.map(([mood]) => `<option>${mood}</option>`).join('')}</select>
    <p></p><button type="button" style="margin:10px 0;padding:8px 14px;border-radius:99px;background:#102c49;color:#fff">Start</button>
    <output style="display:block;font:12px/1.5 var(--patch-mono);white-space:pre"></output>`;
  document.body.append(panel);
  panel.show();
  const [person, task, line, button, output] = ['input', 'select', 'p', 'button', 'output'].map(name => panel.querySelector(name));
  const ids = new WeakMap();
  let next = 1;
  let events = null;

  const describe = () => { line.textContent = tasks.find(([mood]) => mood === task.value)[1]; };
  task.addEventListener('change', describe);
  describe();

  button.addEventListener('click', () => {
    if (!events) {
      events = [];
      button.textContent = 'Stop and save';
      return;
    }
    const recording = { person: person.value.trim(), expected: task.value, screen: [innerWidth, innerHeight], events };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(recording)], { type: 'application/json' }));
    link.download = `mood-${recording.person || 'person'}-${recording.expected}-${Date.now()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    events = null;
    button.textContent = 'Start';
  });

  return {
    /** Keeps positions, times and kinds of place. Elements become plain numbers, so no page text is saved. */
    note(type, event) {
      if (!events) return;
      const entry = { type, ...event };
      if (event.id) {
        if (!ids.has(event.id)) ids.set(event.id, next++);
        entry.id = ids.get(event.id);
      }
      events.push(entry);
    },
    show({ mood, levels }) {
      output.textContent = [mood.toUpperCase(), ...Object.entries(levels).map(([name, value]) => `${name.padEnd(11)}${'█'.repeat(Math.round(value * 12))}`)].join('\n');
    },
    remove() { panel.remove(); },
  };
}
