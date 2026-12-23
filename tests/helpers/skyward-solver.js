import { createRun, tile } from '../../src/games/sky/run.js';

const moves = [
  { move: 1, hold: true, jump: true }, { move: 1 }, { move: -1, hold: true, jump: true }, { move: -1 },
  { move: 0, hold: true, jump: true }, { move: 0 }, { move: 1, hold: true }, { move: -1, hold: true },
];
const kept = ['x', 'y', 'vx', 'vy', 'facing', 'grounded', 'coyote', 'buffer', 'safe', 'sprung', 'step'];

/**
 * Plays Skyward's real physics with a best-first search and says whether the goal can be touched.
 * Rivals are left out. Walls, gaps, lifts, spikes and lasers are not.
 */
export function reach(world, goal, start, limit = 120000) {
  const run = createRun(world);
  run.foes = [];
  run.collectables = [];
  const { player } = run;
  const save = (depth) => ({ depth, time: run.time, respawn: { ...run.respawn }, player: Object.fromEntries(kept.map((key) => [key, player[key]])), lift: player.lift ? run.lifts.indexOf(player.lift) : -1 });
  function load(spot) {
    run.time = spot.time;
    run.state = 'play';
    run.boss = null;
    run.events.length = 0;
    Object.assign(player, spot.player, { hearts: 3, shield: false });
    for (const lift of run.lifts) {
      const share = (1 - Math.cos(run.time * 1.15 + lift.offset)) / 2;
      lift.x = lift.homeX + lift.across * tile * share;
      lift.y = lift.homeY - lift.down * tile * share;
    }
    player.lift = spot.lift < 0 ? null : run.lifts[spot.lift];
  }
  if (start) Object.assign(player, start);

  const heap = [];
  const seen = new Set();
  const lower = (one, two) => heap[one][0] < heap[two][0];
  const swap = (one, two) => { [heap[one], heap[two]] = [heap[two], heap[one]]; };
  function push(spot) {
    let index = heap.push([Math.hypot(goal.x - spot.player.x, (goal.y - spot.player.y) * 0.7) + spot.depth * 1.4, spot]) - 1;
    while (index && lower(index, (index - 1) >> 1)) { swap(index, (index - 1) >> 1); index = (index - 1) >> 1; }
  }
  function pop() {
    const [top] = heap;
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let index = 0; ;) {
        let child = index * 2 + 1;
        if (child >= heap.length) break;
        if (child + 1 < heap.length && lower(child + 1, child)) child++;
        if (!lower(child, index)) break;
        swap(index, child);
        index = child;
      }
    }
    return top[1];
  }

  push(save(0));
  for (let tried = 0; heap.length && tried < limit; tried++) {
    const spot = pop();
    for (const { move, hold = false, jump = false } of moves) {
      load(spot);
      let alive = true;
      for (let tick = 0; tick < 7; tick++) {
        run.step({ move, hold, jump: jump && tick === 0 }, 1 / 60);
        if (run.state === 'down' || run.hits) { run.hits = 0; alive = false; break; }
        if (player.x < goal.x + goal.width && player.x + player.width > goal.x && player.y < goal.y + goal.height && player.y + player.height > goal.y) return true;
      }
      if (!alive) continue;
      const beat = run.lifts.some((lift) => Math.abs(lift.x - player.x) < 600) ? Math.floor(run.time * 2.2) % 12 : run.lasers.some((laser) => Math.abs(laser.x - player.x) < 220) ? Math.floor(run.time * 2.5) % 8 : 0;
      const key = [Math.round(player.x / 14), Math.round(player.y / 14), Math.round(player.vx / 90), Math.round(player.vy / 130), player.grounded, beat].join();
      if (seen.has(key)) continue;
      seen.add(key);
      push(save(spot.depth + 1));
    }
  }
  return false;
}
