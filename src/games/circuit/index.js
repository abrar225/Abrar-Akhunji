import { createLoop } from '../kit/loop';
import { createRace, laps } from './race';
import { buildTrack, tracks } from './tracks';
import { Hud, Menu, Over } from './ui';
import { createView } from './view';

async function mount({ canvas, input, audio, calm, read, write, onHud, onOver }) {
  const roads = tracks.map(buildTrack);
  const view = createView(canvas);
  let race = createRace({ road: roads[0], auto: true });
  let choice = { track: 0, solo: false };
  let hum = null;
  let note = null;
  let noteLeft = 0;
  let big = null;
  let bigLeft = 0;
  let ended = 0;
  let tick = 0;
  let map = null;
  let idle = 0;
  let touring = false;

  const tell = (text, seconds = 1.8) => { note = text; noteLeft = seconds; };
  const shout = (text, seconds = 0.9) => { big = text; bigLeft = seconds; };
  const seconds = (time) => `${Math.floor(time / 60)}:${(time % 60).toFixed(2).padStart(5, '0')}`;

  function step(dt) {
    if (touring) { race.step({}, dt); race.events.length = 0; if (race.time > 60) tour(); return; }
    const steer = input.axis('left', 'right') || (Math.abs(input.stick.x) > 0.12 ? input.stick.x : 0);
    race.step({ steer, gas: input.down('gas') || view.stage.small, brake: input.down('brake'), drift: input.down('drift') }, dt);
    for (const event of race.events) react(event);
    race.events.length = 0;
    const { player } = race;
    hum?.(player.done || race.countdown > 0.2 ? 58 : view.pitch(Math.min(1, player.v / 45)) + (player.drift ? 14 : 0));
    if ((noteLeft -= dt) <= 0) note = null;
    if ((bigLeft -= dt) <= 0) big = null;
    if (ended && (ended -= dt) <= 0) finish();
    if (++tick % 5 === 0) report();
    if (tick % 40 === 0) view.writeBoard(race);
  }

  function react(event) {
    const mine = event.car === race.player;
    if (event.type === 'count') { audio.play('count'); shout(String(Math.ceil(race.countdown - 0.2))); }
    else if (event.type === 'go') { audio.play('go'); shout('Go'); }
    else if (!mine) return;
    else if (event.type === 'boost') audio.play('boost');
    else if (event.type === 'charged') audio.play('pop', 0.8 + event.level * 0.3);
    else if (event.type === 'scrape') { audio.play('scrape'); view.scrape(event.side); }
    else if (event.type === 'bump') audio.play('stomp', 0.7);
    else if (event.type === 'leap') { audio.play('jump'); tell('Hold on', 0.9); }
    else if (event.type === 'landed') audio.play('land');
    else if (event.type === 'fell') { audio.play('hurt'); tell('Too slow for the gap'); }
    else if (event.type === 'lap') {
      audio.play('prize');
      const known = read().ghosts[race.road.plan.id];
      const best = !known || event.lap < known.time;
      if (best && race.bestTrail) {
        write({ ghosts: { ...read().ghosts, [race.road.plan.id]: { time: event.lap, trail: race.bestTrail } } });
        race.ghost = race.bestTrail;
      }
      if (event.number < laps) tell(best ? `Best lap, ${seconds(event.lap)}` : event.number === laps - 1 ? 'Last lap' : seconds(event.lap));
    } else if (event.type === 'finish') { audio.play('win'); shout(race.solo ? 'Finish' : ['1st', '2nd', '3rd', '4th'][race.player.place - 1], 3); ended = 3.2; }
  }

  function finish() {
    loop.stop();
    hum?.(null);
    hum = null;
    audio.music(null);
    const { id } = race.road.plan;
    const { player } = race;
    const { races, ghosts } = read();
    if (!race.solo) { const old = races[id]; write({ races: { ...races, [id]: { place: Math.min(old?.place ?? 4, player.place), time: Math.min(old?.time ?? Infinity, player.done) } } }); }
    onOver({ ...choice, place: player.place, time: player.done, lap: race.bestLap, record: ghosts[id]?.time, table: race.solo ? [] : [...race.cars].sort((a, b) => a.place - b.place).map(({ name, place, bot }) => ({ name, place, you: !bot || name === 'You' })) });
  }

  function report() {
    const { player } = race;
    onHud({
      place: race.solo ? null : player.place, field: race.cars.length, lap: Math.min(laps, player.lap + 1), laps, time: seconds(race.time), best: Number.isFinite(race.bestLap) ? seconds(race.bestLap) : read().ghosts[race.road.plan.id] ? seconds(read().ghosts[race.road.plan.id].time) : null,
      speed: Math.round(Math.max(0, player.v) * 5.4), charge: Math.round(player.charge * 20) / 20, boosting: player.boost > 0, note, big,
    });
    if (map?.isConnected) drawMap();
  }

  function drawMap() {
    const context = map.getContext('2d');
    const { width, height } = map;
    const place = ([x, , z]) => [width / 2 + x * width / 236, height / 2 + z * width / 236];
    context.clearRect(0, 0, width, height);
    context.lineWidth = 11;
    context.lineJoin = 'round';
    context.strokeStyle = '#0c1830cc';
    for (const stroke of [15, 7]) {
      context.lineWidth = stroke;
      context.strokeStyle = stroke === 15 ? '#0c1830cc' : '#f7fbff';
      context.beginPath();
      race.road.slices.forEach((slice, index) => { if (index % 5 === 0) context.lineTo(...place(slice.at)); });
      context.closePath();
      context.stroke();
    }
    for (const car of [...race.cars].reverse()) {
      context.fillStyle = car.index ? ['', '#2f7fd6', '#1fae8a', '#7a55d8'][car.index] : '#ff5a2f';
      context.strokeStyle = '#fff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(...place(race.road.sample(car.s).at), car.index ? 9 : 12, 0, 7);
      context.fill();
      context.stroke();
    }
  }

  const loop = createLoop(step, (passed) => { idle += calm ? 0 : passed * 0.05; view.draw(race, Math.max(0.001, passed), touring ? idle : undefined); });

  // Behind the menu the cars race on their own.
  function tour() {
    race = createRace({ road: roads[choice.track], auto: true, seed: 4 });
    race.countdown = 0;
    view.lay(roads[choice.track]);
    view.begin(race);
    touring = true;
    if (calm) view.draw(race, 0.016, 0.3);
    else loop.start();
  }
  tour();

  return {
    play(option) {
      choice = option;
      touring = false;
      const road = roads[choice.track];
      race = createRace({ road, solo: choice.solo, seed: Math.floor(Math.random() * 1e6), best: read().ghosts[road.plan.id]?.trail });
      view.lay(road);
      view.begin(race);
      note = big = null;
      ended = 0;
      hum?.(null);
      hum = audio.drone();
      loop.start();
    },
    pause() { loop.stop(); },
    resume() { loop.start(); },
    stop() { hum?.(null); hum = null; loop.stop(); tour(); },
    /** Shows a track behind the menu when it is picked. */
    preview(track) { if (!touring || track === choice.track) return; choice = { ...choice, track }; tour(); },
    chart(element) { map = element; },
    peek: () => race,
    dispose() { hum?.(null); loop.stop(); view.dispose(); },
  };
}

export default {
  Menu, Hud, Over, mount,
  blank: { ghosts: {}, races: {} },
  keys: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], drift: ['Space', 'ShiftLeft', 'ShiftRight'] },
  touch: { left: [['left', '←'], ['right', '→']], right: [['drift', 'Drift'], ['brake', 'Brake']] },
  controls: [['Accelerate', '↑ or W'], ['Steer', '← →'], ['Drift, let go to boost', 'Space'], ['Brake', '↓'], ['Pause', 'P']],
};
