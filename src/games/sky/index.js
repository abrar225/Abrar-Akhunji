import { createLoop } from '../kit/loop';
import { worlds } from './levels';
import { createPainter } from './paint';
import { createRun } from './run';
import { Hud, Menu, Over } from './ui';

const song = {
  meadow: { every: 0.19, lead: [3, null, 7, null, 10, 7, null, 12, null, 10, 7, null, 5, null, 3, null], bass: [3, 3, 8, 10] },
  rain: { every: 0.21, lead: [0, null, 3, null, 7, null, 10, 7, null, 5, null, 3, null, null, 2, null], bass: [0, 0, 5, 7] },
  bay: { every: 0.2, lead: [5, null, 9, 12, null, 9, null, 14, 12, null, 9, null, 7, null, 5, null], bass: [5, 2, 10, 12] },
  night: { every: 0.15, lead: [0, 7, 12, 7, null, 7, 10, null, 0, 7, 15, 12, null, 10, 7, null], bass: [0, 0, 3, 10] },
  aurora: { every: 0.24, lead: [7, null, 14, null, 19, null, 16, null, 14, null, 12, null, 11, null, 7, null], bass: [0, 9, 5, 7] },
};

async function mount({ canvas, input, audio, calm, read, write, onHud, onOver }) {
  const painter = await createPainter(canvas, calm);
  let run = null;
  let note = null;
  let noteLeft = 0;
  let shown = '';

  function tell(value, seconds = 2.2) {
    note = value;
    noteLeft = seconds;
  }

  function step(dt) {
    const push = input.axis('left', 'right') || (Math.abs(input.stick.x) > 0.28 ? Math.sign(input.stick.x) : 0);
    const before = run.state;
    run.step({ move: push, hold: input.down('jump'), jump: input.take('jump'), throw: input.take('throw'), drop: input.down('down') || input.stick.y > 0.75 }, dt);
    for (const { sound, x, y, burst, gained } of run.events) {
      audio.play(sound);
      if (burst) painter.burst(burst, x, y);
      if (gained) tell(gained, 3);
    }
    run.events.length = 0;
    if (before === 'play' && run.state === 'boss') tell('boss');
    for (const flag of run.flags) if (flag.up && !flag.told) { flag.told = true; tell('flag', 1.4); }
    if (run.tokens.length > run.told) { run.told = run.tokens.length; tell(run.tokens.at(-1), 3); }
    noteLeft -= dt;
    if (noteLeft <= 0) note = null;
    if (run.state === 'done') finish();
  }

  function finish() {
    loop.stop();
    audio.music(null);
    const { found, best, unlocked } = read();
    const { world, number, stars, starTotal, time, tokens } = run;
    const old = best[world.id];
    write({
      unlocked: Math.max(unlocked, Math.min(worlds.length, number + 2)),
      found: [...new Set([...found, ...tokens])],
      best: { ...best, [world.id]: { stars: Math.max(stars, old?.stars ?? 0), time: Math.min(time, old?.time ?? Infinity) } },
    });
    onOver({ number, stars, starTotal, time, fresh: tokens });
  }

  function draw(dt) {
    if (!run) return;
    painter.draw(run, dt);
    const { player, boss, world, stars, starTotal, state } = run;
    const hud = { hearts: Math.max(0, player.hearts), stars, starTotal, shield: player.shield, power: player.power, world: world.name, note, boss: boss && state === 'boss' ? { name: world.boss.name, left: Math.max(0, boss.hp / world.boss.hp) } : null };
    const key = JSON.stringify(hud);
    if (key === shown) return;
    shown = key;
    onHud(hud);
  }

  const loop = createLoop(step, draw);
  const size = new ResizeObserver(() => { painter.resize(); if (run && !loop.running) painter.draw(run, 0); });
  size.observe(canvas);
  // The menu opens over the first world, waiting.
  run = createRun(0);
  painter.draw(run, 0);

  return {
    play(number) {
      run = createRun(number, { found: read().found });
      run.told = 0;
      shown = '';
      painter.reset();
      tell('start');
      audio.music(song[run.world.id]);
      loop.start();
    },
    pause: () => loop.stop(),
    resume: () => loop.start(),
    stop() { loop.stop(); audio.music(null); },
    /** Lets a test read the state of play. */
    peek: () => run,
    dispose() { loop.stop(); size.disconnect(); painter.dispose(); },
  };
}

export default {
  Menu, Hud, Over, mount,
  blank: { unlocked: 1, found: [], best: {} },
  keys: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], jump: ['Space', 'ArrowUp', 'KeyW', 'KeyZ'], down: ['ArrowDown', 'KeyS'], throw: ['KeyX', 'KeyJ', 'ShiftLeft'] },
  touch: { left: [['left', '←'], ['right', '→']], right: [['jump', 'Jump'], ['throw', 'Throw']] },
  controls: [['Move', '← →'], ['Jump, hold for higher', 'Space'], ['Throw planes', 'X'], ['Drop through clouds', '↓'], ['Pause', 'P']],
};
