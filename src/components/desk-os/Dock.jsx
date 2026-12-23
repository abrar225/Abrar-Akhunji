import { useEffect, useImperativeHandle, useRef } from 'react';
import { DEFAULT_APPS } from './WindowManager';
import OSIcon from './OSIcon';

const iconWidth = 54;
const gap = 7;
const edge = 22;
const roadY = 71;
const reach = 104;
const grow = 0.46;

/** A small suspension bridge. The apps stand on its road, which gives under the ones you lean on. */
export default function Dock({ ref, windows, activeId, moving, inert, onOpen }) {
  const deck = useRef(null);
  const bridge = useRef(null);
  const nudge = useRef(null);

  useImperativeHandle(ref, () => ({
    hop: (appId) => nudge.current?.(appId),
  }));

  useEffect(() => {
    const items = [...deck.current.querySelectorAll('.gg-dock-item')];
    const icons = items.map((item) => item.querySelector('.gg-dock-icon'));
    const [cable, ropes, road, near, far] = bridge.current.children;
    const state = items.map(() => ({ size: 1, sizeSpeed: 0, want: 1, lift: 0, liftSpeed: 0 }));
    let pointer = null;
    let frame = 0;
    let last = 0;

    function draw() {
      const widths = state.map(({ size }) => iconWidth * size);
      const width = edge * 2 + widths.reduce((sum, value) => sum + value, 0) + gap * (items.length - 1);
      let x = edge;
      const middles = widths.map((value) => {
        const middle = x + value / 2;
        x += value + gap;
        return middle;
      });
      // Every icon presses the road down by its own weight.
      const sag = (at) => middles.reduce((sum, middle, index) => {
        const load = (state[index].size - 1) * 9 - state[index].lift * 0.16;
        return load ? sum + load * Math.exp(-(((at - middle) / 44) ** 2)) : sum;
      }, 0);
      const cableAt = (at) => -24 + 78 * (1 - ((at / width) * 2 - 1) ** 2) + sag(at) * 0.55;
      let cablePath = '';
      let roadPath = '';
      let ropePath = '';
      for (let step = 0; step <= 48; step++) {
        const at = (width * step) / 48;
        cablePath += `${step ? 'L' : 'M'}${at.toFixed(1)} ${cableAt(at).toFixed(1)}`;
        roadPath += `${step ? 'L' : 'M'}${at.toFixed(1)} ${(roadY + sag(at)).toFixed(1)}`;
      }
      const spacing = width / Math.round(width / 13);
      for (let at = spacing; at < width - 1; at += spacing) ropePath += `M${at.toFixed(1)} ${cableAt(at).toFixed(1)}V${(roadY + sag(at)).toFixed(1)}`;
      cable.setAttribute('d', cablePath);
      road.setAttribute('d', roadPath);
      ropes.setAttribute('d', ropePath);
      near.setAttribute('transform', 'translate(0 0)');
      far.setAttribute('transform', `translate(${width.toFixed(1)} 0)`);
      items.forEach((item, index) => {
        const { size, lift } = state[index];
        item.style.width = `${widths[index].toFixed(2)}px`;
        icons[index].style.transform = `translateY(${(sag(middles[index]) - lift).toFixed(2)}px) scale(${size.toFixed(4)})`;
      });
    }

    function paint(now) {
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      frame = 0;
      if (pointer !== null) {
        const left = deck.current.getBoundingClientRect().left;
        let x = edge;
        state.forEach((item) => {
          const middle = left + x + (iconWidth * item.size) / 2;
          const near = Math.max(0, 1 - Math.abs(pointer - middle) / reach);
          item.want = 1 + grow * near * near * (3 - 2 * near);
          x += iconWidth * item.size + gap;
        });
      }
      let busy = false;
      for (const item of state) {
        // Two short steps keep the springs steady on a slow frame.
        for (let step = 0; step < 2; step++) {
          item.sizeSpeed += ((item.want - item.size) * 340 - item.sizeSpeed * 26) * (dt / 2);
          item.size += item.sizeSpeed * (dt / 2);
          item.liftSpeed += (-item.lift * 260 - item.liftSpeed * 11) * (dt / 2);
          item.lift += item.liftSpeed * (dt / 2);
        }
        if (Math.abs(item.want - item.size) + Math.abs(item.sizeSpeed) > 0.004 || Math.abs(item.lift) + Math.abs(item.liftSpeed) > 0.1) busy = true;
      }
      draw();
      if (busy) queue();
      else last = 0;
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    draw();
    if (!moving) return;

    function move(event) {
      if (event.pointerType !== 'mouse') return;
      pointer = event.clientX;
      queue();
    }
    function leave() {
      pointer = null;
      state.forEach((item) => { item.want = 1; });
      queue();
    }
    nudge.current = (appId) => {
      state[items.findIndex((item) => item.dataset.appId === appId)].liftSpeed = 330;
      queue();
    };
    const node = deck.current;
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      nudge.current = null;
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerleave', leave);
      items.forEach((item, index) => {
        item.style.removeProperty('width');
        icons[index].style.removeProperty('transform');
      });
    };
  }, [moving]);

  return (
    <nav className="gg-dock" ref={deck} inert={inert} aria-label="Apps">
      <svg className="gg-dock-bridge" aria-hidden="true">
        <g ref={bridge}>
          <path className="gg-cable" />
          <path className="gg-ropes" />
          <path className="gg-road" />
          <path className="gg-tower" d="M-7 86V-22h3v-8h8v8h3V86z" />
          <path className="gg-tower" d="M-7 86V-22h3v-8h8v8h3V86z" />
        </g>
      </svg>
      {DEFAULT_APPS.map(({ id, title, about }) => {
        const open = windows.some((win) => win.appId === id);
        return (
          <button
            key={id}
            type="button"
            className="gg-dock-item"
            data-app-id={id}
            data-open={open}
            data-front={activeId === id}
            onClick={() => onOpen(id)}
            aria-label={`Open ${title}`}
            aria-description={`${about}${open ? ', open' : ''}`}
          >
            <span className="gg-dock-icon"><OSIcon app={id} /></span>
            <span className="gg-dock-tip" aria-hidden="true">{title}<small>{about}</small></span>
            <i className="gg-dock-lamp" aria-hidden="true" />
          </button>
        );
      })}
    </nav>
  );
}
