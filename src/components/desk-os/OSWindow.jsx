import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Maximize2, Minimize2, X } from 'lucide-react';
import { clampWindowBounds, isCompact, windowRect, zoneAt } from './WindowManager';
import { rise, sink, travel, vanish } from './windowMotion';
import OSIcon from './OSIcon';

const dragStart = 4;
const grips = [['right', 1, 0], ['bottom', 0, 1], ['corner', 1, 1]];
const limit = (value, low, high) => Math.min(high, Math.max(low, value));

export default function OSWindow({ win, viewport, active, visible, moving, tile, overview, about, dispatch, onZone, children }) {
  const node = useRef(null);
  const drag = useRef(null);
  const shown = useRef(null);
  const wasMinimized = useRef(true);
  const [leaving, setLeaving] = useState(false);
  const rect = windowRect(win, viewport);
  const { x, y, width, height } = rect;
  const fixed = isCompact(viewport);
  const full = win.maximized;

  // Opening and coming back both start at the dock.
  useLayoutEffect(() => {
    const returned = wasMinimized.current && !win.minimized;
    wasMinimized.current = win.minimized;
    if (!returned) return;
    for (const animation of node.current.getAnimations()) animation.cancel();
    if (moving) rise(node.current, win.appId, { x, y, width, height });
    // Only the change of state starts this; the size is read as it is at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.minimized]);

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { x, y, width, height, viewport };
    if (!before || before.viewport !== viewport || drag.current || !moving) return;
    if (before.x !== x || before.y !== y || before.width !== width || before.height !== height) travel(node.current, before, { x, y, width, height });
  }, [x, y, width, height, viewport, moving]);

  useEffect(() => {
    if (active && visible && !overview && !node.current.contains(document.activeElement)) node.current.focus({ preventScroll: true });
  }, [active, visible, overview]);

  function minimize() {
    if (moving) {
      setLeaving(true);
      sink(node.current, win.appId, rect).finished.catch(() => {}).then(() => setLeaving(false));
    }
    dispatch({ type: 'minimize', id: win.id });
  }

  function close() {
    if (!moving) return dispatch({ type: 'close', id: win.id });
    if (leaving) return;
    setLeaving(true);
    vanish(node.current).finished.catch(() => {}).then(() => dispatch({ type: 'close', id: win.id }));
  }

  function takeHold(event) {
    if (fixed || event.button !== 0 || event.target.closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, base: rect, started: false };
  }

  function carry(event) {
    const held = drag.current;
    if (held?.id !== event.pointerId) return;
    if (!held.started) {
      if (Math.hypot(event.clientX - held.startX, event.clientY - held.startY) < dragStart) return;
      held.started = true;
      node.current.dataset.held = '';
      if (win.maximized || win.snap) {
        // A docked window shrinks back to its own size, still under the pointer.
        const across = (held.startX - held.base.x) / held.base.width;
        held.base = clampWindowBounds({ width: win.width, height: win.height, x: held.startX - win.width * across, y: held.startY - 22 }, viewport);
        dispatch({ type: 'move', id: win.id, x: held.base.x, y: held.base.y });
      }
    }
    held.place = clampWindowBounds({ ...held.base, x: held.base.x + event.clientX - held.startX, y: held.base.y + event.clientY - held.startY }, viewport);
    const lean = limit((event.clientX - held.x) * 0.09, -1.5, 1.5);
    held.x = event.clientX;
    node.current.style.transform = `translate3d(${held.place.x - held.base.x}px, ${held.place.y - held.base.y}px, 0)`;
    if (moving) {
      node.current.style.rotate = `${lean.toFixed(2)}deg`;
      clearTimeout(held.rest);
      held.rest = setTimeout(() => { if (node.current) node.current.style.rotate = '0deg'; }, 70);
    }
    const zone = zoneAt(event.clientX, event.clientY, viewport);
    if (zone !== held.zone) onZone(zone);
    held.zone = zone;
  }

  function letGo(event) {
    const held = drag.current;
    if (held?.id !== event.pointerId) return;
    drag.current = null;
    clearTimeout(held.rest);
    onZone(null);
    if (!held.started) return;
    // The new position replaces the drag offset in one step; only the lean is left to settle.
    const { style } = node.current;
    const lean = getComputedStyle(node.current).rotate;
    style.transition = 'none';
    style.removeProperty('transform');
    style.removeProperty('rotate');
    delete node.current.dataset.held;
    requestAnimationFrame(() => style.removeProperty('transition'));
    if (moving && lean !== 'none') node.current.animate([{ rotate: lean }, { rotate: '0deg' }], { duration: 380, easing: 'cubic-bezier(.2, 1.7, .4, 1)' });
    const zone = event.type === 'pointerup' ? held.zone : null;
    shown.current = { ...held.place, viewport };
    if (zone) dispatch({ type: 'snap', id: win.id, zone });
    else dispatch({ type: 'move', id: win.id, x: held.place.x, y: held.place.y });
  }

  function takeEdge(event) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, base: rect };
  }

  function stretch(event, across, down) {
    const held = drag.current;
    if (held?.id !== event.pointerId) return;
    dispatch({ type: 'resize', id: win.id, width: held.base.width + (event.clientX - held.startX) * across, height: held.base.height + (event.clientY - held.startY) * down });
  }

  return (
    <section
      ref={node}
      className="gg-window"
      tabIndex={-1}
      aria-label={win.title}
      hidden={win.minimized && !leaving}
      inert={overview || leaving}
      data-active={active}
      data-docked={Boolean(full || win.snap)}
      data-leaving={leaving || undefined}
      style={{
        left: x,
        top: y,
        width,
        height,
        zIndex: win.z,
        transform: tile ? `translate(${tile.x - x}px, ${tile.y - y}px) scale(${tile.scale})` : undefined,
      }}
      onFocus={() => { if (!active) dispatch({ type: 'focus', id: win.id }); }}
      onPointerDown={() => { if (!active) dispatch({ type: 'focus', id: win.id }); }}
    >
      <header
        className="gg-titlebar"
        onPointerDown={takeHold}
        onPointerMove={carry}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onDoubleClick={(event) => { if (!fixed && !event.target.closest('button')) dispatch({ type: 'toggleMaximize', id: win.id }); }}
      >
        <div className="gg-title"><OSIcon app={win.appId} /><strong>{win.title}</strong><span>{about}</span></div>
        <div className="gg-controls" role="group" aria-label="Window controls">
          <button type="button" data-cue="minimize" aria-label={`Minimize ${win.title}`} onClick={minimize}><ChevronDown size={18} aria-hidden="true" /></button>
          {!fixed && (
            <button type="button" data-cue="expand" aria-label={`${full ? 'Restore' : 'Maximize'} ${win.title}`} onClick={() => dispatch({ type: 'toggleMaximize', id: win.id })}>
              {full ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
            </button>
          )}
          <button type="button" className="gg-close" data-cue="close" aria-label={`Close ${win.title}`} onClick={close}><X size={17} aria-hidden="true" /></button>
        </div>
      </header>
      <div className="gg-window-body">{children}</div>
      {!fixed && !full && grips.map(([name, across, down]) => (
        <div
          key={name}
          className="gg-grip"
          data-grip={name}
          role="presentation"
          onPointerDown={takeEdge}
          onPointerMove={(event) => stretch(event, across, down)}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
        />
      ))}
    </section>
  );
}
