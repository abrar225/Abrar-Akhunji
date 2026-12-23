import test from 'node:test';
import assert from 'node:assert/strict';
import portfolio from '../../src/data/portfolio.json' with { type: 'json' };
import {
  clampWindowBounds,
  createInitialWindowState,
  DEFAULT_APPS,
  findApp,
  overviewTiles,
  searchSpotlight,
  windowReducer,
  windowRect,
  zoneAt,
  zoneRect,
} from '../../src/components/desk-os/WindowManager.js';
import { isNight, sceneAt } from '../../src/components/desk-os/gateShader.js';

test('opens projects window by default and enforces single-instance focus', () => {
  let state = createInitialWindowState({ width: 1280, height: 800 });
  assert.equal(state.windows.length, 1);
  assert.equal(state.activeId, 'projects');

  state = windowReducer(state, { type: 'open', appId: 'terminal' });
  assert.equal(state.windows.length, 2);
  assert.equal(state.activeId, 'terminal');

  // Re-opening single-instance projects brings it to front without duplicating
  state = windowReducer(state, { type: 'open', appId: 'projects', args: { slug: 'knackhound' } });
  assert.equal(state.windows.length, 2);
  assert.equal(state.activeId, 'projects');
  assert.equal(state.windows.find((w) => w.id === 'projects').args.slug, 'knackhound');
});

test('clamps moved windows so the title bar stays grabbable inside viewport', () => {
  const clamped = clampWindowBounds(
    { x: 9999, y: -200, width: 600, height: 400 },
    { width: 1280, height: 800 },
  );
  assert.ok(clamped.y >= 30);
  assert.ok(clamped.x <= 1280 - 96);

  const narrow = clampWindowBounds({ x: 0, y: 0, width: 900, height: 900 }, { width: 390, height: 700 });
  assert.equal(narrow.width, 374);
  assert.ok(narrow.height <= 654);
});

test('minimize and close restore focus to the next top visible window', () => {
  let state = createInitialWindowState({ width: 1280, height: 800 });
  state = windowReducer(state, { type: 'open', appId: 'resume' });
  state = windowReducer(state, { type: 'minimize', id: 'resume' });
  assert.equal(state.activeId, 'projects');
  assert.equal(state.windows.find((w) => w.id === 'resume').minimized, true);

  state = windowReducer(state, { type: 'focus', id: 'resume' });
  assert.equal(state.windows.find((w) => w.id === 'resume').minimized, false);
  assert.equal(state.activeId, 'resume');

  state = windowReducer(state, { type: 'close', id: 'resume' });
  assert.equal(state.windows.length, 1);
  assert.equal(state.activeId, 'projects');
});

test('spotlight finds KnackHound and Skill Vedanth certification', () => {
  const data = {
    apps: DEFAULT_APPS,
    projects: portfolio.projects,
    posts: [],
    certifications: portfolio.certifications,
    skills: portfolio.skills,
  };
  const kh = searchSpotlight('knackhound', data);
  assert.ok(kh.some((item) => item.title === 'KnackHound' && item.appId === 'projects'));

  const sv = searchSpotlight('skill vedanth', data);
  assert.ok(
    sv.some((item) => item.title === 'Machine Learning with Python Including AI' && item.appId === 'resume'),
  );
});

test('new windows fit above the dock and retain their desktop size through mobile rotation', () => {
  const viewport = { width: 943, height: 640 };
  let state = createInitialWindowState(viewport);
  for (const app of DEFAULT_APPS) state = windowReducer(state, { type: 'open', appId: app.id });
  for (const win of state.windows) {
    assert.ok(win.x >= 0 && win.x + win.width <= viewport.width, win.title);
    assert.ok(win.y >= 34 && win.y + win.height <= viewport.height - 76, win.title);
  }
  const mobile = windowReducer(state, { type: 'viewport', viewport: { width: 390, height: 844 } });
  const back = windowReducer(mobile, { type: 'viewport', viewport });
  assert.deepEqual(back.windows, state.windows);
});

test('halves and quarters fill the work area without overlapping', () => {
  const viewport = { width: 1440, height: 900 };
  const full = zoneRect('full', viewport);
  const [left, right] = ['left', 'right'].map((zone) => zoneRect(zone, viewport));
  assert.ok(left.x + left.width < right.x && right.x + right.width === full.x + full.width);
  const quarters = ['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((zone) => zoneRect(zone, viewport));
  assert.ok(quarters[0].y + quarters[0].height < quarters[2].y && quarters[3].y + quarters[3].height === full.y + full.height);
  assert.deepEqual([zoneAt(2, 450, viewport), zoneAt(1439, 60, viewport), zoneAt(700, 3, viewport), zoneAt(700, 450, viewport)], ['left', 'top-right', 'full', null]);
  assert.equal(zoneAt(0, 300, { width: 390, height: 844 }), null, 'phones do not snap');
});

test('a snapped window keeps its own size for when it is pulled free', () => {
  const viewport = { width: 1440, height: 900 };
  let state = createInitialWindowState(viewport);
  const own = windowRect(state.windows[0], viewport);
  state = windowReducer(state, { type: 'snap', id: 'projects', zone: 'left' });
  assert.deepEqual(windowRect(state.windows[0], viewport), zoneRect('left', viewport));
  state = windowReducer(state, { type: 'move', id: 'projects', x: own.x, y: own.y });
  assert.deepEqual(windowRect(state.windows[0], viewport), own);
});

test('the overview fits any number of windows on screen, side by side', () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    let state = createInitialWindowState(viewport);
    for (const { id } of DEFAULT_APPS) {
      state = windowReducer(state, { type: 'open', appId: id });
      const tiles = Object.values(overviewTiles(state.windows, viewport));
      assert.equal(tiles.length, state.windows.length);
      tiles.forEach((tile, index) => {
        assert.ok(tile.x >= 0 && tile.x + tile.width <= viewport.width && tile.y >= 52 && tile.y + tile.height <= viewport.height - 78);
        for (const other of tiles.slice(index + 1)) {
          assert.ok(tile.x + tile.width <= other.x || other.x + other.width <= tile.x || tile.y + tile.height <= other.y || other.y + other.height <= tile.y);
        }
      });
    }
  }
});

test('apps answer to their own names and to plain words', () => {
  assert.equal(findApp('Shipyard').id, 'projects');
  assert.equal(findApp('terminal').id, 'terminal');
  assert.equal(findApp('music').id, 'music');
  assert.equal(findApp('résumé').id, 'resume');
  assert.equal(findApp(''), undefined);
});

test('the sky changes smoothly through all 24 hours', () => {
  let before = sceneAt(23.95);
  for (let hour = 0; hour < 24; hour += 0.05) {
    const now = sceneAt(hour);
    for (const key of ['skyTop', 'skyLow', 'fog']) now[key].forEach((value, index) => assert.ok(Math.abs(value - before[key][index]) < 0.05, `${key} at ${hour}`));
    before = now;
  }
  assert.ok(isNight(23) && isNight(3) && !isNight(12));
});
