// Shared by the current app and the standalone historical builds.
export function bindVersions(control) {
  const summary = control.querySelector('summary');
  const panel = control.querySelector('ul');
  const links = [...control.querySelectorAll('a')];
  const listeners = new AbortController();
  const { signal } = listeners;
  const close = () => { control.open = false; };
  const outside = event => {
    if (control.open && !control.contains(event.target)) close();
  };

  let frame;
  function scheduleFit() {
    if (control.open && !frame) frame = requestAnimationFrame(fit);
  }
  function fit() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!control.open) return;
    const bounds = control.getBoundingClientRect();
    const view = window.visualViewport;
    const x = view?.offsetLeft || 0;
    const y = view?.offsetTop || 0;
    const width = view?.width || document.documentElement.clientWidth;
    const height = view?.height || innerHeight;
    panel.style.maxWidth = Math.max(1, width - 20) + 'px';
    const panelWidth = panel.offsetWidth;
    const middle = bounds.left + (bounds.width - panelWidth) / 2;
    const left = Math.max(x + 10, Math.min(x + width - panelWidth - 10, middle));
    const below = y + height - bounds.bottom - 20;
    const above = bounds.top - y - 20;
    const flip = below < panel.scrollHeight && above > below;
    panel.style.left = (left - bounds.left) + 'px';
    panel.style.top = flip ? 'auto' : '';
    panel.style.bottom = flip ? 'calc(100% + 8px)' : '';
    panel.style.maxHeight = Math.max(48, flip ? above : below) + 'px';
  }

  // The native toggle event can arrive after the first paint on touch devices.
  const disclosure = new MutationObserver(fit);
  disclosure.observe(control, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('resize', scheduleFit, { signal });
  window.visualViewport?.addEventListener('resize', scheduleFit, { signal });
  window.visualViewport?.addEventListener('scroll', scheduleFit, { signal });
  window.addEventListener('scroll', scheduleFit, { signal, passive: true });
  document.addEventListener('pointerdown', outside, { signal, capture: true });
  // Touch browsers can blur the summary without focusing the tapped link.
  // Closing on focusin outside leaves the link in place through click.
  document.addEventListener('focusin', outside, { signal, capture: true });
  window.addEventListener('pagehide', close, { signal });
  window.addEventListener('popstate', close, { signal });
  panel.addEventListener('click', event => {
    if (event.target.closest('a')) close();
  }, { signal });
  control.addEventListener('keydown', event => {
    if (event.key === 'Escape' && control.open) {
      event.stopPropagation();
      close();
      summary.focus({ preventScroll: true });
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const i = links.indexOf(document.activeElement);
    const n = links.length;
    const next = { ArrowDown: (i + 1) % n, ArrowUp: i < 1 ? n - 1 : i - 1, Home: 0, End: n - 1 }[event.key];
    if (next === undefined || (!control.open && !event.key.startsWith('Arrow'))) return;
    event.preventDefault();
    event.stopPropagation();
    control.open = true;
    fit();
    links[next].focus();
  }, { signal });
  return () => {
    disclosure.disconnect();
    listeners.abort();
    cancelAnimationFrame(frame);
  };
}
