import { aboutDate, tidyCase } from '../../patchbay/aboutContent.js';

// `about` says what each place is for. `words` are other names people may type for it.
export const DEFAULT_APPS = [
  { id: 'projects', title: 'Shipyard', about: 'Projects', words: 'finder files builds work', size: [900, 580], minSize: [440, 320] },
  { id: 'safari', title: 'Ferry', about: 'Browser', words: 'safari web chrome internet', size: [960, 620], minSize: [455, 330] },
  { id: 'mail', title: 'Gull Post', about: 'Write to Abrar', words: 'mail email contact letter', size: [620, 520], minSize: [400, 340] },
  { id: 'photos', title: 'Viewfinder', about: 'Photos', words: 'photos pictures gallery images', size: [780, 560], minSize: [390, 310] },
  { id: 'music', title: 'Pier Radio', about: 'Music', words: 'music songs strick9 audio', size: [840, 580], minSize: [420, 350] },
  { id: 'resume', title: 'Passport', about: 'Résumé', words: 'resume cv preview experience education', size: [760, 570], minSize: [400, 320] },
  { id: 'weather', title: 'Fog Notes', about: 'Articles', words: 'notes blog writing inference weather', size: [800, 560], minSize: [420, 320] },
  { id: 'terminal', title: 'Engine Room', about: 'Terminal', words: 'terminal shell command console', size: [680, 430], minSize: [380, 260] },
  { id: 'games', title: 'Boardwalk', about: 'Games', words: 'arcade games play', size: [800, 660], minSize: [380, 340] },
  { id: 'settings', title: 'Helm', about: 'Settings', words: 'system settings preferences control', size: [660, 560], minSize: [380, 300] },
];

const APP_BY_ID = Object.fromEntries(DEFAULT_APPS.map((app) => [app.id, app]));

export function findApp(name) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  return (
    DEFAULT_APPS.find((app) => [app.id, app.title.toLowerCase(), app.about.toLowerCase()].includes(wanted)) ??
    DEFAULT_APPS.find((app) => app.words.split(' ').includes(wanted))
  );
}

const TITLE_BAR_MIN_VISIBLE = 48;
const AREA = { top: 58, bottom: 106, side: 10 };
const COMPACT_AREA = { top: 52, bottom: 78 };
const GAP = 10;

export const isCompact = (viewport) => viewport.width <= 720 || viewport.height <= 540;

export function clampWindowBounds(rect, viewport) {
  const vw = Math.max(320, viewport?.width ?? 1280);
  const vh = Math.max(320, viewport?.height ?? 800);
  const width = Math.min(rect.width, vw - 16);
  const height = Math.min(rect.height, vh - AREA.top - AREA.bottom);
  const minX = -(width - TITLE_BAR_MIN_VISIBLE * 2);
  const maxX = vw - TITLE_BAR_MIN_VISIBLE * 2;
  const minY = AREA.top;
  const maxY = Math.max(minY, vh - AREA.bottom - TITLE_BAR_MIN_VISIBLE);
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, rect.x))),
    y: Math.round(Math.min(maxY, Math.max(minY, rect.y))),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/** Halves, quarters and the whole work area. */
export function zoneRect(zone, viewport) {
  const width = viewport.width - AREA.side * 2;
  const height = viewport.height - AREA.top - AREA.bottom;
  const halfWidth = Math.floor((width - GAP) / 2);
  const halfHeight = Math.floor((height - GAP) / 2);
  const right = zone.includes('right');
  const lower = zone.includes('bottom');
  const half = zone.includes('left') || right;
  const quarter = zone.includes('top') || lower;
  return {
    x: AREA.side + (right ? width - halfWidth : 0),
    y: AREA.top + (lower ? height - halfHeight : 0),
    width: half ? halfWidth : width,
    height: quarter ? halfHeight : height,
  };
}

/** The zone a window would land in if it were dropped with the pointer here. */
export function zoneAt(x, y, viewport) {
  if (isCompact(viewport)) return null;
  const side = x < 18 ? 'left' : x > viewport.width - 18 ? 'right' : '';
  if (side) {
    if (y < viewport.height * 0.24) return `top-${side}`;
    if (y > viewport.height * 0.7) return `bottom-${side}`;
    return side;
  }
  return y < 12 ? 'full' : null;
}

export function windowRect(win, viewport) {
  if (isCompact(viewport)) {
    return { x: 0, y: COMPACT_AREA.top, width: viewport.width, height: viewport.height - COMPACT_AREA.top - COMPACT_AREA.bottom };
  }
  if (win.maximized) return zoneRect('full', viewport);
  if (win.snap) return zoneRect(win.snap, viewport);
  return { x: win.x, y: win.y, width: win.width, height: win.height };
}

/** Lays every open window out side by side, as large as the screen allows, for the overview. */
export function overviewTiles(windows, viewport) {
  const open = windows.filter((win) => !win.minimized);
  if (!open.length) return {};
  const compact = isCompact(viewport);
  const pad = compact ? 14 : 48;
  const top = compact ? 74 : 104;
  const width = viewport.width - pad * 2;
  const height = viewport.height - top - (compact ? 96 : 138);
  const label = 44;
  let best;
  for (let columns = 1; columns <= open.length; columns++) {
    const rows = Math.ceil(open.length / columns);
    const cell = { width: width / columns, height: height / rows };
    const scales = open.map((win) => {
      const rect = windowRect(win, viewport);
      return Math.min((cell.width - 26) / rect.width, (cell.height - label - 14) / rect.height, 0.78);
    });
    const smallest = Math.min(...scales);
    if (!best || smallest > best.smallest) best = { columns, rows, cell, scales, smallest };
  }
  return Object.fromEntries(
    open.map((win, index) => {
      const rect = windowRect(win, viewport);
      const scale = best.scales[index];
      const row = Math.floor(index / best.columns);
      const inRow = row === best.rows - 1 ? open.length - row * best.columns : best.columns;
      const offset = ((best.columns - inRow) * best.cell.width) / 2;
      return [
        win.id,
        {
          scale,
          x: Math.round(pad + offset + (index % best.columns) * best.cell.width + (best.cell.width - rect.width * scale) / 2),
          y: Math.round(top + row * best.cell.height + (best.cell.height - label - rect.height * scale) / 2),
          width: Math.round(rect.width * scale),
          height: Math.round(rect.height * scale),
        },
      ];
    }),
  );
}

function nextZ(windows) {
  return windows.reduce((max, win) => Math.max(max, win.z), 0) + 1;
}

// Newly opened windows and windows returning from a compact viewport must
// fit in the work area. Manual drags can still leave part of a window offscreen.
function fitInWorkArea(rect, viewport) {
  const bounds = clampWindowBounds(rect, viewport);
  return {
    ...bounds,
    x: Math.max(8, Math.min(bounds.x, viewport.width - bounds.width - 8)),
    y: Math.max(AREA.top, Math.min(bounds.y, viewport.height - bounds.height - AREA.bottom)),
  };
}

export function createInitialWindowState(viewport = { width: 1280, height: 800 }) {
  const state = { windows: [], activeId: null, viewport };
  return windowReducer(state, { type: 'open', appId: 'projects' });
}

export function windowReducer(state, action) {
  const { windows, viewport } = state;

  switch (action.type) {
    case 'viewport': {
      const nextViewport = action.viewport;
      return {
        ...state,
        viewport: nextViewport,
        windows: windows.map((win) =>
          isCompact(nextViewport)
            ? win
            : {
                ...win,
                ...fitInWorkArea(
                  {
                    ...win,
                    width: Math.max(win.minWidth, win.width),
                    height: Math.max(win.minHeight, win.height),
                  },
                  nextViewport,
                ),
              },
        ),
      };
    }

    case 'open': {
      const def = APP_BY_ID[action.appId];
      if (!def) return state;
      const z = nextZ(windows);
      const existing = windows.find((win) => win.appId === def.id);
      if (existing) {
        return {
          ...state,
          activeId: existing.id,
          windows: windows.map((win) =>
            win.id === existing.id
              ? {
                  ...win,
                  minimized: false,
                  z,
                  args: action.args ?? win.args,
                  revision: (win.revision || 0) + (action.args ? 1 : 0),
                }
              : win,
          ),
        };
      }
      const offset = (windows.length % 5) * 26;
      const initial = fitInWorkArea(
        {
          width: def.size[0],
          height: def.size[1],
          x: Math.max(16, (viewport.width - def.size[0]) / 2 - 40 + offset),
          y: Math.max(AREA.top + 8, (viewport.height - def.size[1]) / 2 - 20 + offset),
        },
        viewport,
      );
      const nextWin = {
        id: def.id,
        appId: def.id,
        title: def.title,
        ...initial,
        minWidth: def.minSize[0],
        minHeight: def.minSize[1],
        maximized: false,
        snap: null,
        minimized: false,
        z,
        args: action.args ?? null,
      };
      return {
        ...state,
        activeId: def.id,
        windows: [...windows, nextWin],
      };
    }

    case 'close': {
      const remaining = windows.filter((win) => win.id !== action.id);
      const top = remaining.filter((win) => !win.minimized).sort((a, b) => b.z - a.z)[0];
      return {
        ...state,
        windows: remaining,
        activeId: top?.id ?? null,
      };
    }

    case 'focus': {
      const target = windows.find((win) => win.id === action.id);
      if (!target) return state;
      const z = nextZ(windows);
      return {
        ...state,
        activeId: target.id,
        windows: windows.map((win) => (win.id === target.id ? { ...win, z, minimized: false } : win)),
      };
    }

    case 'minimize': {
      const updated = windows.map((win) => (win.id === action.id ? { ...win, minimized: true } : win));
      const nextActive =
        state.activeId === action.id
          ? (updated.filter((win) => !win.minimized).sort((a, b) => b.z - a.z)[0]?.id ?? null)
          : state.activeId;
      return { ...state, windows: updated, activeId: nextActive };
    }

    case 'toggleMaximize': {
      const z = nextZ(windows);
      return {
        ...state,
        activeId: action.id,
        windows: windows.map((win) =>
          win.id === action.id ? { ...win, maximized: !win.maximized, snap: null, minimized: false, z } : win,
        ),
      };
    }

    case 'snap': {
      const full = action.zone === 'full';
      return {
        ...state,
        windows: windows.map((win) =>
          win.id === action.id ? { ...win, maximized: full, snap: full ? null : action.zone } : win,
        ),
      };
    }

    case 'move': {
      return {
        ...state,
        windows: windows.map((win) => {
          if (win.id !== action.id) return win;
          const clamped = clampWindowBounds({ ...win, x: action.x, y: action.y }, viewport);
          return { ...win, x: clamped.x, y: clamped.y, maximized: false, snap: null };
        }),
      };
    }

    case 'resize': {
      return {
        ...state,
        windows: windows.map((win) => {
          if (win.id !== action.id || win.maximized) return win;
          const from = windowRect(win, viewport);
          const width = Math.max(win.minWidth, Math.min(viewport.width - 16, action.width));
          const height = Math.max(
            win.minHeight,
            Math.min(viewport.height - AREA.top - AREA.bottom, action.height),
          );
          return { ...win, snap: null, ...clampWindowBounds({ ...from, width, height }, viewport) };
        }),
      };
    }

    default:
      return state;
  }
}

export function searchSpotlight(
  query,
  { apps = DEFAULT_APPS, projects = [], posts = [], certifications = [], skills = [] },
) {
  const q = query.trim().toLowerCase();
  const results = [];

  const matches = (...fields) => {
    if (!q) return true;
    const hay = fields.filter(Boolean).join(' ').toLowerCase();
    return q.split(/\s+/).every((term) => hay.includes(term));
  };

  for (const app of apps) {
    if (matches(app.title, app.about, app.words, 'app')) {
      results.push({
        type: 'app',
        id: `app-${app.id}`,
        title: app.title,
        subtitle: app.about,
        appId: app.id,
      });
    }
  }
  for (const project of projects) {
    if (matches(project.title, project.category, project.summary, ...(project.tech || []))) {
      results.push({
        type: 'project',
        id: `proj-${project.slug}`,
        title: project.title,
        subtitle: `${tidyCase(project.category)} project, ${project.year}`,
        appId: 'projects',
        args: { slug: project.slug },
      });
    }
  }
  for (const cert of certifications) {
    if (matches(cert.title, cert.desc, 'certificate internship achievement')) {
      results.push({
        type: 'cert',
        id: `cert-${cert.title}`,
        title: cert.title,
        subtitle: cert.desc,
        appId: 'resume',
        args: { section: 'certifications' },
      });
    }
  }
  for (const skill of skills) {
    if (matches(skill.t, skill.d, 'skill')) {
      results.push({
        type: 'skill',
        id: `skill-${skill.t}`,
        title: skill.t,
        subtitle: skill.d,
        appId: 'resume',
        args: { section: 'skills' },
      });
    }
  }
  for (const post of posts) {
    if (matches(post.title, post.description, ...(post.tags || []))) {
      results.push({
        type: 'post',
        id: `post-${post.slug}`,
        title: post.title,
        subtitle: `Article, ${aboutDate(post.date)}`,
        appId: 'weather',
        args: { slug: post.slug },
      });
    }
  }

  return q ? results.slice(0, 14) : results.slice(0, 10);
}
