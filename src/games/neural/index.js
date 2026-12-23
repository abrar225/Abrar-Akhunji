import { clamp, createLoop } from '../kit/loop';
import { columns, createNet, epochPlan, kinds, layers, maps, pests, price, rowCount } from './net';
import { createPainter } from './paint';
import { Hud, Menu, Over } from './ui';

const song = { every: 0.23, lead: [0, null, 7, null, 3, null, 10, null, 7, null, 12, null, 10, null, 5, null], bass: [0, 8, 3, 10] };

async function mount({ canvas, input, audio, calm, read, write, onHud, onOver }) {
  const painter = createPainter(canvas, calm);
  let net = createNet(0);
  let chosen = 'conv';
  let picked = null;
  let cursor = [6, 4];
  let showCursor = false;
  let speed = 1;
  let note = null;
  let noteLeft = 0;
  let shown = '';
  let ended = 0;
  let shotRest = 0;

  const tell = (text, seconds = 2.4) => { note = text; noteLeft = seconds; };
  const names = (number) => [...new Set(epochPlan(net.map, number).map(([kind]) => pests[kind].name))];

  function choose(kind) { chosen = chosen === kind ? null : kind; picked = null; }
  function press(x, y) {
    if (x < 0 || y < 0 || x >= columns || y >= rowCount) return;
    const tower = net.at(x, y);
    if (tower) { picked = picked === tower ? null : tower; chosen = null; audio.play('pop'); return; }
    picked = null;
    if (chosen) net.build(chosen, x, y);
  }

  function step(dt) {
    for (const [index, kind] of kinds.entries()) if (input.take(`pick${index + 1}`)) { choose(kind); showCursor = true; }
    const [dx, dy] = [Number(input.take('right')) - Number(input.take('left')), Number(input.take('down')) - Number(input.take('up'))];
    if (dx || dy) { cursor = [clamp(cursor[0] + dx, 0, columns - 1), clamp(cursor[1] + dy, 0, rowCount - 1)]; showCursor = true; }
    if (input.take('use')) { showCursor = true; press(...cursor); }
    if (input.take('improve') && picked) net.improve(picked);
    if (input.take('sell') && picked) { net.sell(picked); picked = null; }
    if (input.take('next')) net.begin();
    if (input.take('fast')) speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
    for (let turn = 0; turn < speed; turn++) net.step(dt);
    shotRest -= dt;
    for (const event of net.events) react(event);
    net.events.length = 0;
    if ((noteLeft -= dt) <= 0) note = null;
    if (ended && (ended -= dt) <= 0) finish();
    report();
  }

  function react(event) {
    painter.mark(event);
    const { type } = event;
    if (type === 'shot' || type === 'cut') { if (shotRest <= 0) { shotRest = 0.09; audio.play(type === 'cut' ? 'throw' : 'pop', 0.35); } }
    else if (type === 'squash') audio.play('stomp', 0.5);
    else if (type === 'gone') audio.play('star', 0.35);
    else if (type === 'dropped') audio.play('power', 0.5);
    else if (type === 'built') audio.play('build');
    else if (type === 'sold') audio.play('sell');
    else if (type === 'no') { audio.play('no'); if (noteLeft < 1) tell('Not enough compute, or that square is taken', 1.4); }
    else if (type === 'leak') audio.play('hurt', 0.6);
    else if (type === 'boss') { audio.play('heavy'); tell(event.name); }
    else if (type === 'epoch') { audio.play('go', 0.5); tell(`Epoch ${event.number}`, 1.3); }
    else if (type === 'cleared') { audio.play('prize'); tell(`Epoch ${event.number} done, +${event.bonus} compute`); }
    else if (type === 'won') { audio.play('win'); tell('The network converged', 3); ended = 2.2; }
    else if (type === 'lost') { audio.play('lose'); tell('Accuracy hit zero', 3); ended = 2.2; }
  }

  function finish() {
    loop.stop();
    audio.music(null);
    const won = net.state === 'won';
    const stars = !won ? 0 : net.accuracy >= 95 ? 3 : net.accuracy >= 70 ? 2 : 1;
    const { best, unlocked } = read();
    const old = best[net.map.id];
    if (won) write({ unlocked: Math.max(unlocked, Math.min(maps.length, net.number + 2)), best: { ...best, [net.map.id]: { stars: Math.max(stars, old?.stars ?? 0), accuracy: Math.max(net.accuracy, old?.accuracy ?? 0) } } });
    onOver({ won, stars, number: net.number, accuracy: net.accuracy, epoch: Math.min(net.epoch + (won ? 0 : 1), net.map.epochs), epochs: net.map.epochs, killed: net.killed });
  }

  function report() {
    const hud = {
      money: net.money, accuracy: Math.ceil(net.accuracy), epoch: Math.min(net.epoch + 1, net.map.epochs), epochs: net.map.epochs, active: net.active, over: net.state !== 'play', chosen, speed, note,
      coming: net.active || net.state !== 'play' ? null : names(net.epoch).join(', '),
      picked: picked && { kind: picked.kind, level: picked.level, price: picked.level < 2 ? price(picked) : null, refund: net.refund(picked), boosted: picked.boost > 0 },
    };
    const key = JSON.stringify(hud);
    if (key === shown) return;
    shown = key;
    onHud(hud);
  }

  const loop = createLoop(step, (passed) => painter.draw(net, passed, { cursor, chosen, picked, showCursor }));

  function onMove(event) {
    if (!loop.running || event.pointerType === 'touch') return;
    const [x, y] = painter.cell(event.clientX, event.clientY);
    showCursor = x >= 0 && y >= 0 && x < columns && y < rowCount;
    if (showCursor) cursor = [x, y];
  }
  function onDown(event) {
    if (!loop.running) return;
    const [x, y] = painter.cell(event.clientX, event.clientY);
    if (x < 0 || y < 0 || x >= columns || y >= rowCount) return;
    // Fingers are bigger than squares, so the first tap aims and the second one builds.
    if (event.pointerType === 'touch' && chosen && !net.at(x, y) && (!showCursor || cursor[0] !== x || cursor[1] !== y)) { cursor = [x, y]; showCursor = true; picked = null; tell('Tap again to build', 1.2); return; }
    cursor = [x, y];
    press(x, y);
  }
  const size = new ResizeObserver(() => { painter.resize(); if (!loop.running) painter.draw(net, 0, { cursor, showCursor: false }); });
  size.observe(canvas);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  painter.draw(net, 0, { cursor, showCursor: false });

  return {
    choose, next: () => net.begin(), improve: () => picked && net.improve(picked),
    sell() { if (picked) net.sell(picked); picked = null; },
    fast: () => { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; },
    play(number) {
      net = createNet(number, Math.floor(Math.random() * 1e9));
      painter.clear();
      chosen = 'conv';
      picked = null;
      showCursor = false;
      speed = 1;
      ended = 0;
      shown = '';
      tell(number === 0 ? 'Build beside the path, then start the epoch' : net.map.name, 4);
      audio.music(song);
      loop.start();
    },
    pause: () => loop.stop(),
    resume: () => loop.start(),
    stop() { loop.stop(); audio.music(null); },
    peek: () => net,
    dispose() { loop.stop(); size.disconnect(); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown); },
  };
}

export default {
  Menu, Hud, Over, mount,
  blank: { unlocked: 1, best: {} },
  keys: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], use: ['Enter', 'Space'], improve: ['KeyU'], sell: ['KeyX'], next: ['KeyN'], fast: ['KeyF'], ...Object.fromEntries(kinds.map((kind, index) => [`pick${index + 1}`, [`Digit${index + 1}`]])) },
  controls: [['Pick a layer', `1 to ${Object.keys(layers).length}`], ['Move', 'Arrows or mouse'], ['Build or select', 'Enter or click'], ['Upgrade', 'U'], ['Sell', 'X'], ['Next epoch', 'N'], ['Speed', 'F']],
};
