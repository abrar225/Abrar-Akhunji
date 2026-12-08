import { useEffect, useId, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';

const DRAG_DISTANCE = 6;
const KEY_STEP = 22;
const MAX_SPEED = 900;
const EDGE = 20;

const directions = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const limit = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

function paint(paper) {
  paper.node.style.translate = `${paper.x}px ${paper.y}px`;
  paper.node.style.rotate = `${paper.angle}deg`;
}

function reset(paper) {
  Object.assign(paper, { x: 0, y: 0, vx: 0, vy: 0, angle: 0 });
  paper.node.style.removeProperty('translate');
  paper.node.style.removeProperty('rotate');
  paper.node.style.removeProperty('z-index');
}

function settleAgainstEdges(paper) {
  const x = limit(paper.x, paper.minX, paper.maxX);
  const y = limit(paper.y, paper.minY, paper.maxY);
  if (paper.x !== x) paper.vx *= -.46;
  if (paper.y !== y) paper.vy *= -.46;
  paper.x = x;
  paper.y = y;
}

function bindGravity(field) {
  const papers = Array.from(field.children, (slot, index) => ({
    slot, node: slot.firstElementChild, phase: index * 2.1, x: 0, y: 0, vx: Math.cos(index * 2.1) * 24, vy: -34, angle: 0,
    minX: 0, maxX: 0, minY: 0, maxY: 0,
  }));
  const byNode = new Map(papers.map(paper => [paper.node, paper]));
  let visible = false;
  let frame = 0;
  let previous = 0;
  let age = 0;
  let drag;
  let ignoreClickUntil = 0;
  let layer = papers.length;

  function measure() {
    const stage = field.getBoundingClientRect();
    for (const paper of papers) {
      const slot = paper.slot.getBoundingClientRect();
      const left = slot.left - stage.left;
      const top = slot.top - stage.top;
      paper.minX = Math.min(0, EDGE - left);
      paper.maxX = Math.max(0, stage.width - left - paper.node.offsetWidth - EDGE);
      paper.minY = Math.min(0, EDGE - top);
      paper.maxY = Math.max(0, stage.height - top - paper.node.offsetHeight - EDGE);
      settleAgainstEdges(paper);
      paint(paper);
    }
  }

  function stopFrame() {
    cancelAnimationFrame(frame);
    frame = previous = 0;
  }

  function queue() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = 0;
    const dt = previous ? Math.min((now - previous) / 1000, .033) : 1 / 60;
    previous = now;
    age += dt;

    const damping = Math.exp(-dt * 1.25);
    for (const paper of papers) {
      if (paper === drag?.paper) continue;
      paper.vx = (paper.vx + Math.cos(age * .47 + paper.phase) * 18 * dt) * damping;
      paper.vy = (paper.vy + Math.sin(age * .59 + paper.phase) * 18 * dt) * damping;
      paper.x += paper.vx * dt;
      paper.y += paper.vy * dt;
      settleAgainstEdges(paper);
      paper.angle += (limit(paper.vx * .013, -4, 4) - paper.angle) * Math.min(1, dt * 5);
      paint(paper);
    }
    queue();
  }

  function cancelDrag() {
    if (!drag) return;
    const { paper, id } = drag;
    drag = undefined;
    delete paper.node.dataset.grabbed;
    if (field.hasPointerCapture(id)) field.releasePointerCapture(id);
  }

  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    ignoreClickUntil = 0;
    const paper = byNode.get(event.target.closest('.climb-paper'));
    if (!paper) return;
    measure();
    paper.vx = paper.vy = 0;
    paper.node.style.zIndex = ++layer;
    drag = {
      paper, id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY,
      x: paper.x, y: paper.y, sampleTime: event.timeStamp, vx: 0, vy: 0, moved: false,
    };
  }

  function pointerMove(event) {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_DISTANCE) return;
    const { paper } = drag;
    if (!drag.moved) {
      field.setPointerCapture(event.pointerId);
      paper.node.dataset.grabbed = '';
      drag.moved = true;
    }
    event.preventDefault();
    const dt = Math.max((event.timeStamp - drag.sampleTime) / 1000, .012);
    drag.vx = limit((event.clientX - drag.lastX) / dt, -MAX_SPEED, MAX_SPEED);
    drag.vy = limit((event.clientY - drag.lastY) / dt, -MAX_SPEED, MAX_SPEED);
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    drag.sampleTime = event.timeStamp;
    paper.x = limit(drag.x + dx, paper.minX, paper.maxX);
    paper.y = limit(drag.y + dy, paper.minY, paper.maxY);
    paper.angle = limit(drag.vx * .008, -4, 4);
    paint(paper);
  }

  function release(event) {
    if (event.pointerId !== drag?.id) return;
    if (drag.moved) {
      ignoreClickUntil = event.timeStamp + 500;
      if (event.type === 'pointerup' && event.timeStamp - drag.sampleTime < 110) {
        drag.paper.vx = drag.vx;
        drag.paper.vy = drag.vy;
      }
    }
    cancelDrag();
  }

  function click(event) {
    // A pointer release after dragging must never follow the certificate link.
    if (event.detail && ignoreClickUntil && event.timeStamp <= ignoreClickUntil) {
      ignoreClickUntil = 0;
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function preventNativeDrag(event) {
    event.preventDefault();
  }

  function raiseFocusedPaper(event) {
    const paper = byNode.get(event.target.closest('.climb-paper'));
    if (paper) paper.node.style.zIndex = ++layer;
  }

  function keydown(event) {
    if (event.key === 'Escape' && drag && !event.defaultPrevented) {
      event.preventDefault();
      ignoreClickUntil = event.timeStamp + 500;
      cancelDrag();
      return;
    }
    const paper = byNode.get(event.target);
    const direction = directions[event.key];
    if (!paper || !direction || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    paper.node.style.zIndex = ++layer;
    const [x, y] = direction;
    paper.x += x * KEY_STEP;
    paper.y += y * KEY_STEP;
    paper.vx = x * 35;
    paper.vy = y * 35;
    settleAgainstEdges(paper);
    paint(paper);
  }

  function visibility() {
    if (visible && !document.hidden) queue();
    else {
      cancelDrag();
      stopFrame();
    }
  }

  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visibility();
  });
  const resize = new ResizeObserver(measure);
  viewport.observe(field);
  resize.observe(field);
  for (const paper of papers) resize.observe(paper.slot);
  field.addEventListener('pointerdown', pointerDown);
  field.addEventListener('lostpointercapture', release);
  field.addEventListener('click', click, true);
  field.addEventListener('dragstart', preventNativeDrag);
  field.addEventListener('focusin', raiseFocusedPaper);
  window.addEventListener('pointermove', pointerMove, { passive: false });
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('keydown', keydown);
  document.addEventListener('visibilitychange', visibility);

  return () => {
    cancelDrag();
    stopFrame();
    papers.forEach(reset);
    viewport.disconnect();
    resize.disconnect();
    field.removeEventListener('pointerdown', pointerDown);
    field.removeEventListener('lostpointercapture', release);
    field.removeEventListener('click', click, true);
    field.removeEventListener('dragstart', preventNativeDrag);
    field.removeEventListener('focusin', raiseFocusedPaper);
    window.removeEventListener('pointermove', pointerMove);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
    window.removeEventListener('keydown', keydown);
    document.removeEventListener('visibilitychange', visibility);
  };
}

export default function AboutPapers({ papers, motion }) {
  const field = useRef(null);
  const id = useId();

  useEffect(() => {
    if (motion) return bindGravity(field.current);
  }, [motion, papers]);

  return <section id="papers" className="climb-papers climb-grid" aria-labelledby="climb-papers-title">
    <div className="climb-wrap">
      <header className="climb-papers-heading">
        <div>
          <p className="climb-label">Loose papers</p>
          <h2 id="climb-papers-title">Awards <span className="climb-serif">&amp;</span> certificates</h2>
        </div>
        {motion && <p className="climb-gravity-hint">Drag or flick the papers. Use arrow keys when focused.</p>}
      </header>
      <ul id={`${id}-field`} className="climb-paper-field" ref={field} data-gravity={motion ? 'on' : 'off'}>
        {papers.map(({ title, desc, driveLink, label }, index) => <li className="climb-paper-slot" key={title}>
          <article className="climb-paper" tabIndex={motion ? 0 : undefined} aria-labelledby={`${id}-paper-${index}`}
            onClick={motion && driveLink ? event => {
              if (event.detail && !event.target.closest('a')) event.currentTarget.querySelector('a')?.click();
            } : undefined}>
            <p className="climb-paper-top" data-paper-label={label}>{label}<span aria-hidden="true" /></p>
            <h3 id={`${id}-paper-${index}`}>{title}</h3>
            <p>{desc}</p>
            {driveLink && <a className="climb-paper-link" href={driveLink} target="_blank" rel="noreferrer"
              aria-label={`View certificate: ${title}`}>View certificate <ArrowUpRight size={15} aria-hidden="true" /></a>}
          </article>
        </li>)}
      </ul>
    </div>
  </section>;
}
