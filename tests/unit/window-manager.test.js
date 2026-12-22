import test from 'node:test';
import assert from 'node:assert/strict';
import portfolio from '../../src/data/portfolio.json' with { type: 'json' };
import {
  clampWindowBounds,
  createInitialWindowState,
  DEFAULT_APPS,
  searchSpotlight,
  windowReducer,
} from '../../src/components/desk-os/WindowManager.js';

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
