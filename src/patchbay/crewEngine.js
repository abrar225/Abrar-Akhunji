import {
  clamp, clearCrewTyping, crewAgents, crewBlockMark, crewBlockRough, crewTyping,
  drawCrewMark, drawCrewTyping, measureCrewTyping,
} from './crewPieces.js';

const leadingMargin = 88;
const trailingMargin = 96;
const scrollKeys = new Set([' ', 'Spacebar', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']);

function travelDuration(agent, target) {
  return clamp(350, Math.hypot(target.x - agent.x, target.y - agent.y) / 1.4, 900);
}

function arc(agent, from, to, progress) {
  const ease = progress * progress * (3 - 2 * progress);
  const side = agent.index % 2 ? -1 : 1;
  const bend = side * .12 * ease * (1 - ease);
  agent.x = from.x + (to.x - from.x) * ease - (to.y - from.y) * bend;
  agent.y = from.y + (to.y - from.y) * ease + (to.x - from.x) * bend;
}

function pageBox(node, origin) {
  const { left, top, width, height } = node.getBoundingClientRect();
  return { x: left - origin.left, y: top - origin.top, width, height };
}

function showAgent(agent, visible) {
  if (agent.visible === visible) return;
  agent.visible = visible;
  agent.element.hidden = !visible;
  agent.element.style.display = visible ? '' : 'none';
}

export function createCrewEngine({ root, layer, onLog, onMode, onDone, onDraftDone }) {
  const sections = [...root.querySelectorAll('[data-crew-section]')].map(node => ({ node, blocks: [], rect: null }));
  const bySection = new Map(sections.map(section => [section.node, section]));
  const blocks = [...root.querySelectorAll('[data-block]')].map((node, index) => ({
    node,
    order: Number(node.dataset.order ?? index),
    name: node.dataset.name ?? 'the block',
    code: node.dataset.code ?? `<${node.localName}>`,
    requested: node.dataset.agent,
    section: bySection.get(node.closest('[data-crew-section]')),
    heading: node.querySelector('h1[data-crew-type], h2[data-crew-type], h1 [data-crew-type], h2 [data-crew-type]'),
    decoration: null,
    typing: null,
  })).sort((a, b) => a.order - b.order);
  for (const block of blocks) block.section?.blocks.push(block);

  const small = matchMedia('(max-width: 700px)');
  const visible = new Set();
  const jobs = new Map();
  const controls = new AbortController();
  const signal = { signal: controls.signal };
  const passive = { ...signal, passive: true };
  let agents = [];
  let activeSection = sections[0];
  let frame = 0;
  let scheduleTimer = 0;
  let run = 0;
  let started = 0;
  let mode = 'done';
  let forceFollow = false;
  let disposed = false;
  let inView = true;
  let emailHovered = false;
  let emailRelease = 0;
  let layerTop = 0;
  let width = 0;
  let height = 0;
  let viewTop = 0;
  let scrollTarget = null;
  let lastWheel = -Infinity;
  let touchStart = null;
  let nextAgent = 0;
  let replay = null;
  let outro = null;
  let draftTask = null;
  const heading = blocks.find(block => block.heading?.closest('h1'));
  const email = blocks.find(block => block.requested === 'Zephyr');

  function report(agent, text, at = performance.now()) {
    if (!disposed) onLog?.({ agent: agent?.name ?? null, text, elapsed: Math.max(0, at - started) });
  }

  function setMode(next) {
    mode = next;
    root.dataset.crewMode = next;
    if (next === 'done') root.removeAttribute('aria-busy');
    else root.setAttribute('aria-busy', 'true');
    if (!disposed) onMode?.(next);
  }

  function measure() {
    if (disposed) return;
    const origin = layer.getBoundingClientRect();
    viewTop = window.scrollY;
    layerTop = origin.top + viewTop;
    width = window.innerWidth;
    height = window.innerHeight;
    for (const section of sections) section.rect = pageBox(section.node, origin);
    for (const block of blocks) {
      block.rect = pageBox(block.node, origin);
      if (block.heading) block.textBounds = measureCrewTyping(block.heading, origin.left, origin.top);
    }
    if (draftTask) {
      draftTask.chip = pageBox(draftTask.chipNode, origin);
      for (const part of draftTask.parts) part.bounds = measureCrewTyping(part.element, origin.left, origin.top);
    }
    syncRoster();
    requestSchedule();
  }

  function syncRoster() {
    for (const agent of agents.slice(6)) {
      if (small.matches) agent.element.remove();
      else if (agent.element.parentElement !== layer) layer.append(agent.element);
    }
  }

  function createCursors() {
    if (!agents.length) agents = crewAgents(layer);
    syncRoster();
    layer.dataset.active = '';
    delete layer.dataset.fading;
    outro = null;
  }

  function hideCursors() {
    delete layer.dataset.active;
    delete layer.dataset.fading;
    for (const agent of agents) showAgent(agent, false);
  }

  function setBlockState(block, state) {
    block.decoration?.remove();
    block.decoration = null;
    block.node.dataset.state = state;
    delete block.node.dataset.crewReveal;
    if (state === 'rough') {
      block.decoration = crewBlockRough(block.code);
      block.node.append(block.decoration);
    }
  }

  function clearJob(block) {
    const job = jobs.get(block);
    if (job) {
      job.agent.busy = false;
      jobs.delete(block);
    }
    clearCrewTyping(block.typing);
    block.typing = null;
    return job;
  }

  function doneBlock(block, announce, at) {
    const job = clearJob(block);
    setBlockState(block, 'done');
    if (announce) {
      block.node.dataset.crewReveal = '';
      report(job?.agent, `built ${block.name}`, at);
    }
    if (block === email) emailRelease ||= at + 320;
  }

  function cancelFollow() {
    if (scrollTarget == null) return;
    scrollTarget = null;
    window.scrollTo({ top: viewTop, behavior: 'instant' });
  }

  function scrollTo(top) {
    const destination = Math.max(0, top);
    if (Math.abs(destination - viewTop) < 12 || Math.abs(destination - (scrollTarget ?? Infinity)) < 12) return;
    scrollTarget = destination;
    window.scrollTo({ top: destination, behavior: 'smooth' });
  }

  function handover() {
    if (mode === 'rebuilding' && !forceFollow && replay) {
      replay.manual = true;
      cancelFollow();
    }
    if (mode === 'following' && !forceFollow) {
      cancelFollow();
      setMode('manual');
      requestSchedule();
    }
  }

  function cancelDraft() {
    if (!draftTask) return;
    for (const part of draftTask.parts) clearCrewTyping(part.typing);
    delete draftTask.chipNode.dataset.crewSelecting;
    draftTask.agent.busy = false;
    draftTask = null;
    if (mode === 'done' && !outro) hideCursors();
  }

  function building() {
    return mode !== 'done' || blocks.some(({ node }) => node.hasAttribute('data-state') && node.dataset.state !== 'done');
  }

  function settle(at, flyAway) {
    if (mode !== 'done') {
      setMode('done');
      report(null, `Built in ${Math.max(.1, (at - started) / 1000).toFixed(1)}s`, at);
      onDone?.();
    }
    if (!agents.length) return;
    if (inView && !document.hidden) {
      outro = { from: at + (flyAway ? 0 : 1500), duration: flyAway ? 550 : 360, flyAway };
      ensureFrame();
    } else hideCursors();
  }

  function finish({ fade = false } = {}) {
    if (disposed) return;
    const at = performance.now();
    run += 1;
    clearTimeout(scheduleTimer);
    scheduleTimer = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    replay = null;
    outro = null;
    const pendingDraft = draftTask?.title;
    cancelDraft();
    cancelFollow();
    if (building()) {
      const hasRun = mode !== 'done';
      for (const block of blocks) doneBlock(block, false, at);
      if (fade && hasRun) settle(at, true);
      else {
        setMode('done');
        onDone?.();
      }
    }
    if (!fade || !outro) hideCursors();
    if (pendingDraft) onDraftDone?.(pendingDraft);
  }

  function openAgent(requested) {
    const pool = agents.slice(0, small.matches ? 6 : agents.length);
    if (requested) return pool.find(agent => agent.name === requested && !agent.busy);
    for (let offset = 0; offset < pool.length; offset += 1) {
      const index = (nextAgent + offset) % pool.length;
      if (!pool[index].busy) {
        nextAgent = index + 1;
        return pool[index];
      }
    }
    return undefined;
  }

  function startJob(block, agent, at) {
    const first = block === heading && block.section === sections[0];
    jobs.set(block, {
      agent, at, from: { x: agent.x, y: agent.y },
      travel: first ? 345 : travelDuration(agent, block.rect),
      drag: clamp(300, Math.hypot(block.rect.width, block.rect.height) / 1.6, 700),
      phase: 'travel', mark: null, typeStart: 0,
    });
    agent.busy = true;
  }

  function advanceJob(block, job, at) {
    const { rect } = block;
    const elapsed = at - job.at;
    const { agent, travel, drag } = job;
    if (elapsed < travel) {
      arc(agent, job.from, rect, clamp(0, elapsed / travel, 1));
      return;
    }

    if (job.phase === 'travel') {
      setBlockState(block, 'mark');
      job.mark = crewBlockMark();
      block.decoration = job.mark.element;
      block.node.append(block.decoration);
      job.phase = 'mark';
      report(agent, `marked ${block.name}`, at);
    }
    if (elapsed < travel + drag) {
      const dragProgress = clamp(0, (elapsed - travel) / drag, 1);
      const w = rect.width * dragProgress;
      const h = rect.height * dragProgress;
      drawCrewMark(job.mark, w, h);
      agent.x = rect.x + w;
      agent.y = rect.y + h;
    } else if (job.phase === 'mark') {
      setBlockState(block, 'rough');
      job.phase = 'rough';
      agent.x = rect.x + rect.width;
      agent.y = rect.y + rect.height;
      report(agent, `sketched ${block.name}`, at);
    }

    const completing = elapsed >= travel + drag + 300;
    const startsTyping = block === heading || completing;
    if (block.textBounds && startsTyping) {
      if (!block.typing) {
        block.typing = crewTyping(block.heading, agent);
        job.typeStart = at;
      }
      const count = 1 + Math.floor((at - job.typeStart) / 28);
      drawCrewTyping(block.typing, block.textBounds, count, agent);
      if (count < block.textBounds.stops.length || !completing) return;
      report(agent, `typed ${block.name}`, at);
    }
    if (completing) {
      doneBlock(block, true, at);
      requestSchedule();
    }
  }

  function remaining(section) {
    return section.blocks.filter(block => block.node.dataset.state !== 'done' && !jobs.has(block));
  }

  function fitted(block, active) {
    if (!active.length) return true;
    const top = Math.min(block.rect.y, ...active.map(job => job.rect.y));
    const bottom = Math.max(block.rect.y + block.rect.height, ...active.map(job => job.rect.y + job.rect.height));
    return bottom - top <= height - leadingMargin - trailingMargin;
  }

  function follow(active) {
    if (mode !== 'following' || !active.length || draftTask || emailHovered || performance.now() < emailRelease ||
      (email && email.node.dataset.state !== 'done')) return;
    const upper = layerTop + Math.min(...active.map(block => block.rect.y)) - leadingMargin;
    const lower = layerTop + Math.max(...active.map(block => block.rect.y + block.rect.height)) - height + trailingMargin;
    if (lower > viewTop) scrollTo(Math.min(lower, upper));
    else if (forceFollow && upper < viewTop) scrollTo(upper);
  }

  function schedule() {
    scheduleTimer = 0;
    if (disposed || (mode !== 'following' && mode !== 'manual')) return;
    const at = performance.now();
    const complete = blocks.every(block => block.node.dataset.state === 'done');
    if (complete) {
      settle(at, false);
      return;
    }
    if (!inView || document.hidden || draftTask) return;

    const sectionsToBuild = mode === 'manual'
      ? sections.filter(section => visible.has(section))
      : [sections.find(section => section.blocks.some(block => block.node.dataset.state !== 'done'))].filter(Boolean);
    const cap = small.matches ? 2 : 4;
    for (const section of sectionsToBuild) {
      if (section !== activeSection) {
        nextAgent += 2;
        activeSection = section;
      }
      const candidates = remaining(section);
      if (section === sections[0]) {
        // Give a first-time visitor the headline and usable email before moving the page.
        const priority = block => block === heading ? -2 : block === email ? -1 : block.order;
        candidates.sort((a, b) => priority(a) - priority(b));
      }
      if (mode === 'manual') {
        const distance = block => Math.max(0, viewTop + leadingMargin - layerTop - block.rect.y - block.rect.height,
          layerTop + block.rect.y - viewTop - height + trailingMargin);
        candidates.sort((a, b) => distance(a) - distance(b));
      }
      for (const block of candidates) {
        if (jobs.size >= cap) break;
        const active = [...jobs.keys()];
        const priority = block === heading || block === email;
        const below = layerTop + block.rect.y + block.rect.height > viewTop + height - trailingMargin;
        const holdingLead = (email && email.node.dataset.state !== 'done') || at < emailRelease;
        if (mode === 'following' && !priority && below && (holdingLead || emailHovered)) continue;
        if (mode === 'following' && !priority && !fitted(block, active)) break;
        const agent = openAgent(block.requested);
        if (agent) startJob(block, agent, at);
      }
    }
    follow([...jobs.keys()]);
    if (jobs.size) ensureFrame();
    if (!jobs.size && mode === 'following' && at < emailRelease) requestSchedule(emailRelease - at);
  }

  function requestSchedule(delay = 0) {
    if (disposed || scheduleTimer) return;
    const generation = run;
    scheduleTimer = window.setTimeout(() => {
      if (generation === run) schedule();
    }, Math.max(0, delay));
  }

  function frameNeeded() {
    return inView && !document.hidden && (Boolean(replay || outro || draftTask) || jobs.size > 0);
  }

  function ensureFrame() {
    if (!frame && !disposed && frameNeeded()) frame = requestAnimationFrame(tick);
  }

  function resetCursors() {
    const vicinity = sections[0]?.rect;
    for (const agent of agents) {
      agent.x = (vicinity?.x ?? 0) + (agent.index + 1) * width / (agents.length + 2);
      agent.y = (vicinity?.y ?? 0) + 120 + agent.index % 4 * 45;
      agent.busy = false;
    }
  }

  function begin(at, play, manual = false) {
    createCursors();
    resetCursors();
    started = at;
    emailRelease = 0;
    activeSection = sections[0];
    forceFollow = play;
    lastWheel = -Infinity;
    touchStart = null;
    nextAgent = 0;
    for (const block of blocks) setBlockState(block, 'empty');
    setMode(manual ? 'manual' : 'following');
    requestSchedule();
  }

  function drawCursors(at) {
    const center = activeSection?.rect;
    const onlyDraft = mode === 'done' && !outro;
    const leave = outro?.flyAway ? clamp(0, (at - outro.from) / outro.duration, 1) : 0;
    for (const agent of agents) {
      const { element } = agent;
      showAgent(agent, !(small.matches && agent.index >= 6) && (!onlyDraft || agent.busy));
      if (!agent.visible) continue;
      if (!agent.busy && center) {
        const radius = 80 + (agent.index % 5) * 42;
        const angle = at / (1200 + agent.index * 50) + agent.index * 2.39996;
        const focalX = clamp(60, width * (.32 + agent.index % 2 * .30), width - 70);
        const focalY = clamp(center.y + 65, viewTop - layerTop + height * .44, center.y + Math.max(65, center.height - 90));
        const x = clamp(8, focalX + radius * Math.cos(angle), Math.max(8, width - 74));
        const y = clamp(8, focalY + radius * .59 * Math.sin(angle), center.y + center.height);
        agent.x += (x - agent.x) * .035;
        agent.y += (y - agent.y) * .035;
      }
      const flee = (agent.index % 2 ? -1 : 1) * leave * 130;
      element.style.transform = `translate3d(${agent.x + flee}px,${agent.y - leave * 65}px,0)`;
    }
  }

  function advanceReplay(at) {
    const elapsed = at - replay.at;
    while (replay.index >= 0 && elapsed >= (blocks.length - 1 - replay.index) * 40) {
      const block = blocks[replay.index];
      setBlockState(block, 'rough');
      replay.clearing.push({ block, at: elapsed + 110 });
      replay.index -= 1;
    }
    while (replay.clearing[0]?.at <= elapsed) setBlockState(replay.clearing.shift().block, 'empty');
    if (replay.index < 0 && !replay.clearing.length) {
      const { manual } = replay;
      replay = null;
      begin(at, forceFollow, manual);
    }
  }

  function advanceDraft(at) {
    const task = draftTask;
    const { agent, chip, parts, at: began, firstTravel, secondTravel, from } = task;
    const pressAt = firstTravel;
    const leaveAt = pressAt + 115;
    const typeAt = leaveAt + secondTravel;
    const chipEdge = { x: chip.x + Math.min(60, chip.width / 3), y: chip.y + chip.height * .6 };
    const first = parts.find(part => part.bounds)?.bounds;
    if (!first) {
      cancelDraft();
      onDraftDone?.(task.title);
      requestSchedule();
      return;
    }
    const target = { x: first.x, y: first.y + 24 };
    const elapsed = at - began;
    if (elapsed < pressAt) {
      arc(agent, from, chipEdge, elapsed / firstTravel);
      return;
    }
    if (!task.picked) {
      task.picked = true;
      task.chipNode.dataset.crewSelecting = '';
      report(agent, `picked ${task.title}`, at);
    }
    if (elapsed < leaveAt) return;
    delete task.chipNode.dataset.crewSelecting;
    if (elapsed < typeAt) {
      arc(agent, chipEdge, target, (elapsed - leaveAt) / secondTravel);
      return;
    }
    let count = 1 + Math.floor((elapsed - typeAt) / 12);
    for (const part of parts) {
      if (!part.bounds) continue;
      if (count <= 0) return;
      const length = part.bounds.stops.length;
      if (part.typing) drawCrewTyping(part.typing, part.bounds, Math.min(count, length), agent);
      if (count < length) return;
      if (part.typing) {
        clearCrewTyping(part.typing);
        part.typing = null;
      }
      count -= length;
    }
    report(agent, 'typed the draft', at);
    cancelDraft();
    onDraftDone?.(task.title);
    requestSchedule();
  }

  function tick(at) {
    frame = 0;
    if (!frameNeeded() || disposed) return;
    if (replay) advanceReplay(at);
    for (const [block, job] of jobs) advanceJob(block, job, at);
    if (draftTask) advanceDraft(at);
    if (outro && at >= outro.from) {
      layer.dataset.fading = '';
      if (at >= outro.from + outro.duration) {
        outro = null;
        if (!draftTask) hideCursors();
      }
    }
    if (layer.hasAttribute('data-active')) drawCursors(at);
    ensureFrame();
  }

  function start({ rebuild = false, play = false } = {}) {
    if (disposed) return;
    run += 1;
    clearTimeout(scheduleTimer);
    scheduleTimer = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    cancelDraft();
    cancelFollow();
    for (const block of blocks) clearJob(block);
    replay = null;
    outro = null;
    measure();
    if (document.hidden) {
      setMode('following');
      finish();
      return;
    }
    if (!rebuild) {
      begin(performance.now(), play);
      return;
    }
    forceFollow = play;
    hideCursors();
    setMode('rebuilding');
    replay = { at: performance.now(), index: blocks.length - 1, clearing: [] };
    scrollTo(0);
    ensureFrame();
  }

  function draft(chipNode, draftNode, title) {
    cancelDraft();
    if (disposed || document.hidden || !inView || mode === 'rebuilding') return false;
    const elements = [...draftNode.querySelectorAll('[data-crew-type]')];
    const origin = layer.getBoundingClientRect();
    const parts = elements.map(element => ({ element, bounds: measureCrewTyping(element, origin.left, origin.top) }))
      .filter(part => part.bounds);
    if (!parts.length) return false;

    const wasVisible = layer.hasAttribute('data-active');
    createCursors();
    const block = blocks.find(candidate => candidate.node === draftNode);
    if (block && block.node.dataset.state !== 'done') doneBlock(block, false, performance.now());
    const agent = openAgent('Mistral') ?? openAgent();
    if (!agent) return false;

    const chip = pageBox(chipNode, origin);
    if (!wasVisible) {
      agent.x = chip.x + Math.min(85, chip.width / 2);
      agent.y = Math.max(0, chip.y - 90);
    }
    agent.busy = true;
    const from = { x: agent.x, y: agent.y };
    const chipEdge = { x: chip.x + Math.min(60, chip.width / 3), y: chip.y + chip.height * .6 };
    const target = { x: parts[0].bounds.x, y: parts[0].bounds.y + 24 };
    const at = performance.now();
    if (!started) started = at;
    for (const part of parts) part.typing = crewTyping(part.element, agent);
    draftTask = {
      agent, from, chip, chipNode, title, at, parts,
      firstTravel: travelDuration(agent, chipEdge),
      secondTravel: travelDuration(chipEdge, target),
    };
    cancelFollow();
    ensureFrame();
    return true;
  }

  function onScroll() {
    viewTop = window.scrollY;
    if (scrollTarget != null && Math.abs(viewTop - scrollTarget) < 3) scrollTarget = null;
    if (mode === 'following' || mode === 'manual') requestSchedule();
  }

  function wheel(event) {
    if (Math.abs(event.deltaY) < 5 || event.ctrlKey) return;
    const now = performance.now();
    if (now - lastWheel <= 500) handover();
    lastWheel = now;
  }

  function keydown(event) {
    if (event.key === 'Tab' || event.key === 'Escape') {
      if (building() || draftTask) finish({ fade: true });
    } else if (scrollKeys.has(event.key) && !event.target.closest?.('a, button, input, select, textarea, [contenteditable]')) handover();
  }

  const intersections = new IntersectionObserver(entries => {
    if (disposed) return;
    for (const entry of entries) {
      const section = bySection.get(entry.target);
      if (section) {
        if (entry.isIntersecting) visible.add(section);
        else visible.delete(section);
      } else {
        inView = entry.isIntersecting;
        if (!inView) {
          cancelAnimationFrame(frame);
          frame = 0;
          if (replay) finish();
          for (const block of jobs.keys()) doneBlock(block, false, performance.now());
          const pendingDraft = draftTask?.title;
          cancelDraft();
          if (pendingDraft) onDraftDone?.(pendingDraft);
          if (outro) {
            outro = null;
            hideCursors();
          }
        }
      }
    }
    requestSchedule();
    ensureFrame();
  });
  intersections.observe(root);
  for (const section of sections) intersections.observe(section.node);

  const sizes = new ResizeObserver(measure);
  sizes.observe(root);
  for (const block of blocks) sizes.observe(block.node);

  window.addEventListener('resize', measure, passive);
  window.addEventListener('scroll', onScroll, passive);
  window.addEventListener('wheel', wheel, passive);
  window.addEventListener('touchstart', event => { touchStart = event.touches[0]?.clientY; }, passive);
  window.addEventListener('touchmove', event => {
    if (touchStart != null && Math.abs(event.touches[0]?.clientY - touchStart) >= 60) handover();
  }, passive);
  document.addEventListener('keydown', keydown, { ...signal, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); }, signal);
  window.addEventListener('pagehide', () => finish(), signal);
  document.fonts?.addEventListener('loadingdone', measure, signal);
  email?.node.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') {
      emailHovered = true;
      cancelFollow();
    }
  }, passive);
  email?.node.addEventListener('pointerleave', () => { emailHovered = false; requestSchedule(); }, passive);

  function dispose() {
    if (disposed) return;
    disposed = true;
    run += 1;
    controls.abort();
    intersections.disconnect();
    sizes.disconnect();
    clearTimeout(scheduleTimer);
    cancelAnimationFrame(frame);
    cancelDraft();
    if (root.isConnected) cancelFollow();
    for (const block of blocks) {
      clearJob(block);
      block.decoration?.remove();
      delete block.node.dataset.state;
      delete block.node.dataset.crewReveal;
    }
    root.removeAttribute('aria-busy');
    delete root.dataset.crewMode;
    hideCursors();
    layer.replaceChildren();
  }

  return { start, finish, draft, cancelDraft, dispose };
}
