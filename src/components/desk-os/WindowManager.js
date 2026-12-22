export const DEFAULT_APPS = [
  { id: 'projects', title: 'Finder', icon: 'folder', size: [860, 560], minSize: [440, 320], single: true },
  { id: 'safari', title: 'Safari', icon: 'compass', size: [920, 600], minSize: [455, 330], single: true },
  { id: 'mail', title: 'Mail', icon: 'mail', size: [620, 470], minSize: [400, 300], single: true },
  { id: 'photos', title: 'Photos', icon: 'photos', size: [760, 540], minSize: [390, 310], single: true },
  { id: 'music', title: 'Music', icon: 'music', size: [822, 570], minSize: [420, 350], single: true },
  { id: 'resume', title: 'Preview', icon: 'file', size: [740, 560], minSize: [400, 320], single: true },
  { id: 'weather', title: 'Notes', icon: 'radio', size: [780, 540], minSize: [420, 320], single: true },
  {
    id: 'terminal',
    title: 'Terminal',
    icon: 'terminal',
    size: [660, 420],
    minSize: [380, 260],
    single: true,
  },
  { id: 'games', title: 'Arcade', icon: 'gamepad', size: [680, 500], minSize: [380, 340], single: true },
  {
    id: 'settings',
    title: 'System Settings',
    icon: 'sliders',
    size: [620, 460],
    minSize: [380, 300],
    single: true,
  },
];

export const APP_BY_ID = Object.fromEntries(DEFAULT_APPS.map((app) => [app.id, app]));

const TITLE_BAR_MIN_VISIBLE = 48;
const MENU_BAR_HEIGHT = 34;
const DOCK_SAFE_HEIGHT = 76;

export function clampWindowBounds(rect, viewport) {
  const vw = Math.max(320, viewport?.width ?? 1280);
  const vh = Math.max(320, viewport?.height ?? 800);
  const width = Math.min(rect.width, vw - 16);
  const height = Math.min(rect.height, vh - MENU_BAR_HEIGHT - DOCK_SAFE_HEIGHT);
  const minX = -(width - TITLE_BAR_MIN_VISIBLE * 2);
  const maxX = vw - TITLE_BAR_MIN_VISIBLE * 2;
  const minY = MENU_BAR_HEIGHT;
  const maxY = Math.max(minY, vh - DOCK_SAFE_HEIGHT - TITLE_BAR_MIN_VISIBLE);
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, rect.x))),
    y: Math.round(Math.min(maxY, Math.max(minY, rect.y))),
    width: Math.round(width),
    height: Math.round(height),
  };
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
    y: Math.max(MENU_BAR_HEIGHT, Math.min(bounds.y, viewport.height - bounds.height - DOCK_SAFE_HEIGHT)),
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
          nextViewport.width <= 720 || nextViewport.height <= 540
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
      const existing = def.single ? windows.find((win) => win.appId === def.id) : null;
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
      const isCompact = viewport.width <= 720 || viewport.height <= 540;
      const initial = fitInWorkArea(
        {
          width: def.size[0],
          height: def.size[1],
          x: Math.max(16, (viewport.width - def.size[0]) / 2 - 40 + offset),
          y: Math.max(MENU_BAR_HEIGHT + 16, (viewport.height - def.size[1]) / 2 - 20 + offset),
        },
        viewport,
      );
      const id = def.single ? def.id : `${def.id}-${Date.now()}`;
      const nextWin = {
        id,
        appId: def.id,
        title: action.title ?? def.title,
        icon: def.icon,
        ...initial,
        minWidth: def.minSize[0],
        minHeight: def.minSize[1],
        maximized: isCompact,
        minimized: false,
        z,
        args: action.args ?? null,
      };
      return {
        ...state,
        activeId: id,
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
          win.id === action.id ? { ...win, maximized: !win.maximized, minimized: false, z } : win,
        ),
      };
    }

    case 'move': {
      return {
        ...state,
        windows: windows.map((win) => {
          if (win.id !== action.id || win.maximized) return win;
          const clamped = clampWindowBounds({ ...win, x: action.x, y: action.y }, viewport);
          return { ...win, x: clamped.x, y: clamped.y };
        }),
      };
    }

    case 'resize': {
      return {
        ...state,
        windows: windows.map((win) => {
          if (win.id !== action.id || win.maximized) return win;
          const width = Math.max(win.minWidth, Math.min(viewport.width - 16, action.width));
          const height = Math.max(
            win.minHeight,
            Math.min(viewport.height - MENU_BAR_HEIGHT - DOCK_SAFE_HEIGHT, action.height),
          );
          return { ...win, ...clampWindowBounds({ ...win, width, height }, viewport) };
        }),
      };
    }

    case 'setTitle': {
      return {
        ...state,
        windows: windows.map((win) => (win.id === action.id ? { ...win, title: action.title } : win)),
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
    if (matches(app.title, app.id, 'app')) {
      results.push({
        type: 'app',
        id: `app-${app.id}`,
        title: app.title,
        subtitle: 'Application',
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
        subtitle: `${project.category} · ${project.status}`,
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
        subtitle: `Inference Weather · ${post.date}`,
        appId: 'weather',
        args: { slug: post.slug },
      });
    }
  }

  return q ? results.slice(0, 14) : results.slice(0, 10);
}
