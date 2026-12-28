export const rows = 15;
const base = 12;

// A level is drawn from left to right. Every placement counts from the start of the piece just laid,
// and `up` counts tiles above its ground.
function draw(plan) {
  const cells = new Map();
  const things = [];
  let x = 0;
  let from = 0;
  let ground = base;
  const put = (column, row, tile) => { if (row >= 0) cells.set(`${column},${row}`, tile); };
  const pen = {
    flat(length, rise = 0) {
      ground -= rise;
      from = x;
      for (let column = 0; column < length; column++) for (let row = ground; row < rows; row++) put(x + column, row, '#');
      x += length;
      return pen;
    },
    gap(length) { from = x; x += length; return pen; },
    cloud(at, up, length) { for (let column = 0; column < length; column++) put(from + at + column, ground - up, '='); return pen; },
    block(at, up, width = 1, height = 1) { for (let column = 0; column < width; column++) for (let row = 0; row < height; row++) put(from + at + column, ground - up + row, '#'); return pen; },
    spikes(at, length) { for (let column = 0; column < length; column++) put(from + at + column, ground - 1, '^'); return pen; },
    box(at, up, prize = 'star') { put(from + at, ground - up, '?'); things.push({ kind: 'box', column: from + at, row: ground - up, prize }); return pen; },
    spring(at) { things.push({ kind: 'spring', column: from + at, row: ground - 1 }); return pen; },
    stars(at, up, length = 1, bow = 0) {
      for (let index = 0; index < length; index++) things.push({ kind: 'star', column: from + at + index, row: ground - up - (length > 1 ? Math.sin(index / (length - 1) * Math.PI) * bow : 0) });
      return pen;
    },
    foe(at, type, up = 1) { things.push({ kind: 'foe', type, column: from + at, row: ground - up }); return pen; },
    lift(at, up, across, down = 0, length = 3) { things.push({ kind: 'lift', column: from + at, row: ground - up, across, down, length }); return pen; },
    laser(at, up, height, phase = 0) { things.push({ kind: 'laser', column: from + at, row: ground - up, height, phase }); return pen; },
    token(at, up, slug) { things.push({ kind: 'token', column: from + at, row: ground - up, slug }); return pen; },
    veil(at, up, width, height) { things.push({ kind: 'veil', column: from + at, row: ground - up, width, height }); return pen; },
    flag(at) { things.push({ kind: 'flag', column: from + at, row: ground }); return pen; },
  };
  plan(pen);
  const arena = { from: x, to: x + 24 };
  ground = base;
  pen.flat(24);
  for (let row = 0; row < base; row++) put(x, row, '#');
  return { cells, things, width: x + 1, arena };
}

export const worlds = [
  {
    id: 'meadow', name: 'Low Cloud', gravity: 1, grip: 1, boss: { name: 'The Storm Kite', hp: 3, moves: ['hover', 'swoop', 'hover', 'rest'] },
    plan: (w) => w
      .flat(14).stars(7, 1, 3).box(11, 4, 'star')
      .flat(9).foe(5, 'puff').stars(2, 4, 3).cloud(2, 3, 3)
      .gap(3).stars(0, 3, 3, 1)
      .flat(10).foe(4, 'puff').box(5, 4, 'kite').box(6, 4).box(7, 4)
      .flat(5, 1).stars(1, 1, 3).flat(5, 1).foe(2, 'puff').cloud(1, 3, 3).token(2, 5, 'get-vanished')
      .gap(4).stars(0, 3, 4, 1.4).flat(9).spring(6).cloud(7, 7, 6).stars(8, 8, 4)
      .flat(8).cloud(1, 9, 5).token(3, 10, 'gourmetgo').flag(4)
      .flat(6, -2).spikes(2, 2).stars(2, 4, 2)
      .gap(4).cloud(1, 1, 2).stars(1, 2, 2)
      .flat(12).foe(3, 'puff').foe(8, 'hopper').box(6, 4, 'shield')
      .gap(3).flat(4, 1).gap(3).flat(4, 1).gap(3).stars(0, 3, 3, 1)
      .flat(12).block(5, 5, 7, 2).block(5, 3, 1, 3).veil(5, 3, 7, 3).cloud(1, 3, 2).stars(8, 1, 3)
      .flat(7).foe(3, 'gull', 4).stars(2, 1, 4)
      .flat(10, -2).foe(4, 'puff').foe(7, 'puff').box(2, 4, 'plane')
      .gap(4).stars(0, 3, 4, 1.4)
      .flat(6).block(0, 7, 6, 1).stars(1, 1, 4).cloud(5, 3, 1)
      .gap(5).cloud(1, 3, 3).cloud(0, 6, 2).stars(1, 4, 3)
      .flat(9).cloud(0, 8, 3).token(1, 9, 'library-management').flag(6).foe(4, 'gull', 5)
      .flat(8).foe(3, 'hopper').stars(1, 1, 6)
      .gap(4).stars(0, 3, 4, 1.4).flat(9).box(4, 4, 'shield').flag(6),
  },
  {
    id: 'rain', name: 'Rain Front', gravity: 1, grip: 0.42, wind: 150, boss: { name: 'Old Thunderhead', hp: 4, moves: ['hover', 'rain', 'hover', 'rain', 'rest'] },
    plan: (w) => w
      .flat(13).stars(6, 1, 4).foe(10, 'puff')
      .gap(3).flat(8).foe(4, 'spiker').cloud(2, 3, 4).stars(2, 4, 4)
      .flat(5, 1).box(2, 4, 'plane').gap(4).stars(0, 3, 4, 1.4)
      .flat(9).foe(3, 'puff').foe(6, 'hopper').spikes(8, 1)
      .gap(3).cloud(0, 2, 3).stars(0, 3, 3)
      .flat(6, 1).foe(3, 'drone', 4)
      .gap(6).lift(0, 0, 3).stars(1, 3, 4, 1)
      .flat(9).flag(2).spring(6).cloud(7, 7, 4).stars(7, 8, 3)
      .flat(7).cloud(2, 9, 4).token(4, 10, 'kids-space')
      .flat(7, -2).spikes(2, 3).cloud(2, 3, 3).foe(6, 'puff')
      .gap(4).cloud(1, 1, 2)
      .flat(10).foe(3, 'spiker').foe(7, 'drone', 5).box(5, 4, 'shield')
      .gap(3).flat(3, 1).gap(3).flat(3, 1).gap(3).flat(3).gap(4).stars(0, 3, 4, 1.4)
      .flat(12).block(3, 6, 8, 2).block(10, 4, 1, 3).veil(4, 4, 6, 4).token(8, 1, 'real-vs-ai').stars(5, 1, 3).cloud(0, 3, 2)
      .flat(8).foe(4, 'gull', 4).flag(6)
      .flat(9, -2).foe(3, 'puff').foe(5, 'puff').foe(7, 'puff')
      .gap(7).lift(0, 1, 4).stars(2, 4, 4, 1)
      .flat(10).foe(5, 'spiker').box(3, 4, 'kite').box(4, 4).token(7, 3, 'taped-wall')
      .gap(4).flat(8).foe(4, 'drone', 4).stars(1, 1, 6).box(2, 4, 'shield').flag(6),
  },
  {
    id: 'bay', name: 'Foghorn Bay', gravity: 1, grip: 1, boss: { name: 'Captain Gull', hp: 4, moves: ['swoop', 'shots', 'swoop', 'rest'] },
    plan: (w) => w
      .flat(12).stars(5, 1, 5).foe(9, 'gull', 3)
      .gap(6).lift(0, 0, 3).stars(1, 3, 4, 1)
      .flat(8).foe(3, 'hopper').box(5, 4, 'plane')
      .gap(3).cloud(0, 2, 3).gap(3).cloud(0, 4, 3).stars(0, 5, 3).gap(3).cloud(0, 2, 3)
      .flat(9).foe(4, 'puff').foe(6, 'gull', 4)
      .gap(5).lift(1, 0, 0, 5).stars(2, 7, 1).flat(7, 5).stars(1, 1, 4).flag(5)
      .gap(3).flat(7, -1).foe(3, 'spiker').cloud(2, 3, 3).stars(2, 4, 3)
      .gap(8).lift(0, 0, 5).stars(1, 3, 6, 1)
      .flat(7, -2).foe(4, 'drone', 5).block(6, 9, 1, 6)
      .flat(9).block(0, 9, 8, 1).block(7, 8, 1, 5).veil(1, 8, 6, 7).cloud(1, 3, 3).cloud(4, 5, 3).token(5, 6, 'fixo-cli')
      .flat(8, -2).foe(3, 'puff').foe(6, 'hopper').box(4, 4, 'shield')
      .gap(4).cloud(1, 2, 2).stars(1, 3, 2)
      .flat(8).spring(5).foe(2, 'gull', 4).cloud(6, 7, 3).stars(6, 8, 3)
      .gap(4).cloud(0, 7, 3).gap(4).cloud(0, 8, 3).token(1, 9, 'cattle-breed').cloud(0, 2, 3)
      .flat(9).flag(3).foe(6, 'spiker')
      .gap(7).lift(0, 0, 4).foe(3, 'gull', 5)
      .flat(6, 1).gap(7).lift(0, 1, 4).stars(2, 4, 3)
      .flat(11).foe(4, 'drone', 4).foe(7, 'puff').box(6, 4, 'shield').flag(9),
  },
  {
    id: 'night', name: 'Night Shift', gravity: 1, grip: 1, boss: { name: 'Null', hp: 5, moves: ['slam', 'slam', 'shots', 'rest'] },
    plan: (w) => w
      .flat(13).stars(5, 1, 3).laser(10, 4, 4)
      .flat(8).foe(4, 'puff').box(3, 4, 'shield').box(4, 4)
      .gap(3).flat(6, 1).laser(3, 5, 5, 0.5).gap(3).flat(6, 1).foe(3, 'drone', 5)
      .gap(4).stars(0, 3, 4, 1.4)
      .flat(12).cloud(0, 2, 2).block(2, 4, 9, 1).laser(4, 3, 3).laser(7, 3, 3, 0.5).stars(2, 5, 9).token(10, 5, 'brain-tumor')
      .flat(6, -2).flag(2).foe(4, 'spiker')
      .gap(6).lift(0, 1, 3).laser(3, 8, 5)
      .flat(9).foe(3, 'hopper').foe(6, 'hopper').box(5, 4, 'plane')
      .flat(5, 2).flat(5, 2).foe(2, 'puff').spring(4)
      .flat(8).block(0, 5, 1, 5).cloud(1, 7, 3).stars(1, 8, 3)
      .flat(9, -2).block(1, 5, 7, 1).block(7, 5, 1, 5).veil(1, 4, 6, 4).cloud(0, 7, 2).stars(2, 1, 4)
      .flat(8, -2).spikes(1, 2).foe(5, 'drone', 4).cloud(1, 3, 2)
      .gap(3).cloud(0, 2, 3).gap(3).cloud(0, 4, 3).laser(1, 9, 5, 0.3).gap(3).cloud(0, 6, 3).gap(3).cloud(0, 8, 3).token(1, 9, 'knackhound')
      .flat(10).flag(3).foe(6, 'spiker').foe(8, 'gull', 4)
      .gap(8).lift(0, 0, 5).laser(4, 7, 5)
      .flat(6, 1).laser(3, 5, 5).gap(4).flat(6, 1).laser(3, 5, 5, 0.5).gap(4)
      .flat(10).cloud(2, 3, 2).cloud(5, 6, 3).token(6, 7, 'packetlark').foe(6, 'puff')
      .flat(9, -2).box(3, 4, 'shield').box(4, 4, 'kite').foe(6, 'drone', 5).flag(8),
  },
  {
    id: 'aurora', name: 'Upper Air', gravity: 0.6, grip: 0.8, boss: { name: 'The Deadline', hp: 6, moves: ['hover', 'rain', 'swoop', 'slam', 'shots', 'rest'] },
    plan: (w) => w
      .flat(12).stars(5, 2, 5, 1).box(9, 5, 'kite')
      .gap(6).stars(0, 4, 6, 2).flat(5, 2).foe(2, 'gull', 5)
      .gap(6).cloud(2, 3, 2).stars(2, 5, 2).flat(5, 1).foe(3, 'drone', 5)
      .gap(5).cloud(1, 3, 3).gap(5).cloud(1, 6, 3).stars(1, 7, 3).gap(5).cloud(1, 3, 3)
      .flat(9).flag(2).foe(5, 'spiker').laser(7, 5, 5)
      .gap(9).lift(0, 0, 6).foe(5, 'gull', 5).stars(2, 5, 5, 1)
      .flat(6, -3).foe(3, 'hopper').box(2, 5, 'plane')
      .gap(6).cloud(2, 2, 2).laser(4, 9, 6).gap(5).cloud(0, 4, 2).laser(3, 9, 6, 0.5)
      .flat(8).spring(6).foe(3, 'drone', 6)
      .gap(6).cloud(1, 9, 4).token(3, 10, 'framecast-studio').cloud(1, 2, 3)
      .flat(9).flag(3).foe(5, 'spiker').foe(7, 'puff').box(4, 5, 'shield')
      .gap(5).stars(0, 4, 5, 2).flat(4, 1).gap(6).stars(0, 4, 6, 2).flat(5)
      .gap(5).lift(1, 0, 0, 5).flat(8, 4).block(1, 6, 7, 1).block(7, 6, 1, 6).veil(1, 5, 6, 5).token(5, 1, 'fixo-flow').cloud(0, 3, 1)
      .flat(9, -4).foe(3, 'gull', 5).foe(6, 'gull', 6)
      .gap(6).cloud(2, 3, 2).gap(6).cloud(1, 5, 2).laser(4, 11, 7)
      .flat(11).foe(4, 'spiker').foe(7, 'drone', 5).box(3, 5, 'shield').box(5, 5, 'plane').flag(9),
  },
];

export const buildLevel = (world) => draw(world.plan);
