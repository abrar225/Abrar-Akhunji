import { useEffect } from 'react';

const calm = { x: 0, y: 0 };
const tau = Math.PI * 2;
const rainSeeds = Array.from({ length: 96 }, (_, index) => ({
  x: (index * .618034) % 1,
  y: (index * .414214) % 1,
  speed: 300 + index % 7 * 40,
  length: 10 + index % 5 * 3,
}));

function drawRain(context, width, height, elapsed) {
  context.lineWidth = 1;
  context.strokeStyle = '#edf7ff56';
  context.beginPath();
  for (const drop of rainSeeds) {
    const travel = elapsed * drop.speed;
    const x = ((drop.x * width + travel * .24) % (width + 24)) - 12;
    const y = ((drop.y * height + travel) % (height + 28)) - 14;
    context.moveTo(x, y);
    context.lineTo(x + drop.length * .24, y + drop.length);
  }
  context.stroke();
}

function drawWake(context, ripples, time, light) {
  for (const ripple of ripples) {
    const age = (time - ripple.time) / 820;
    const radius = ripple.size * (.34 + age * 1.2);
    const fade = (1 - age) ** 2;
    const glow = context.createRadialGradient(ripple.x, ripple.y, 0, ripple.x, ripple.y, radius);
    glow.addColorStop(0, light ? '#b8e9ff00' : '#9bcaff00');
    glow.addColorStop(.66, light ? '#d7f8ff12' : '#91baff16');
    glow.addColorStop(.84, light ? '#effcff51' : '#bad6ff45');
    glow.addColorStop(1, '#d6edff00');

    context.save();
    context.translate(ripple.x, ripple.y);
    context.rotate(ripple.angle);
    context.scale(1, .68 + age * .23);
    context.translate(-ripple.x, -ripple.y);
    context.globalAlpha = fade;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(ripple.x, ripple.y, radius, 0, tau);
    context.fill();
    context.strokeStyle = light ? '#effbff48' : '#b8dcff45';
    context.lineWidth = 1.2;
    context.beginPath();
    context.ellipse(ripple.x, ripple.y, radius * .82, radius * .83, 0, .38, Math.PI * 1.75);
    context.stroke();
    context.restore();
  }
}

export function useSkyMotion(heroRef, canvasRef, nameRef, motion, weather) {
  useEffect(() => {
    const hero = heroRef.current;
    const name = nameRef?.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!motion || !context) return;

    const menu = document.getElementById('patch-menu');
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const ripples = [];
    const target = { ...calm };
    const current = { ...calm };
    let visible = false;
    let frame = 0;
    let width = 1;
    let height = 1;
    let previous = 0;
    let wetTime = 0;
    let nextRipple = 0;
    let lastPointer = null;
    const raining = weather === 'rainy' || weather === 'rainy-night';
    const daylight = weather !== 'moonlight' && weather !== 'rainy-night';

    function allowed() {
      return visible && !document.hidden && !menu?.open;
    }

    function queue() {
      if (!frame && allowed()) frame = requestAnimationFrame(draw);
    }

    function draw(time) {
      frame = 0;
      if (!allowed()) return;
      const delta = previous ? Math.min(time - previous, 40) : 16;
      previous = time;
      const step = 1 - Math.exp(-delta / 100);
      current.x += (target.x - current.x) * step;
      current.y += (target.y - current.y) * step;

      if (name) {
        const nameRect = name.getBoundingClientRect();
        const exit = Math.max(0, Math.min(1, (66 - nameRect.top) / Math.max(1, nameRect.height)));
        hero.style.setProperty('--sky-name-exit', exit.toFixed(3));
      }
      hero.style.setProperty('--sky-pointer-x', current.x.toFixed(3));
      hero.style.setProperty('--sky-pointer-y', current.y.toFixed(3));

      while (ripples.length && time - ripples[0].time >= 820) ripples.shift();
      context.clearRect(0, 0, width, height);
      if (raining) {
        wetTime += delta / 1000;
        drawRain(context, width, height, wetTime);
      }
      drawWake(context, ripples, time, daylight);

      const settling = Math.abs(target.x - current.x) + Math.abs(target.y - current.y) > .006;
      if (raining || settling || ripples.length) queue();
      else previous = 0;
    }

    function resize() {
      width = Math.max(1, hero.clientWidth);
      height = Math.max(1, hero.clientHeight);
      const resolution = Math.min(devicePixelRatio || 1, 1.25, 1500 / width);
      canvas.width = Math.max(1, Math.round(width * resolution));
      canvas.height = Math.max(1, Math.round(height * resolution));
      context.setTransform(resolution, 0, 0, resolution, 0, 0);
      queue();
    }

    function move(event) {
      if (event.pointerType !== 'mouse' || !fine.matches || !allowed()) return;
      const rect = hero.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      target.x = x / width * 2 - 1;
      target.y = y / height * 2 - 1;

      const time = performance.now();
      const dx = lastPointer ? x - lastPointer.x : 1;
      const dy = lastPointer ? y - lastPointer.y : 0;
      if (time >= nextRipple && Math.hypot(dx, dy) >= 6) {
        ripples.push({ x, y, time, angle: Math.atan2(dy, dx), size: Math.min(102, 49 + Math.hypot(dx, dy) * .52) });
        nextRipple = time + 46;
        lastPointer = { x, y };
      } else if (!lastPointer) {
        lastPointer = { x, y };
      }
      queue();
    }

    function leave() {
      Object.assign(target, calm);
      lastPointer = null;
      queue();
    }

    function updateActivity() {
      const active = allowed();
      hero.dataset.skyActive = String(active);
      if (active) {
        hero.dataset.skyCanvas = 'true';
        queue();
        return;
      }
      delete hero.dataset.skyCanvas;
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      ripples.length = 0;
      lastPointer = null;
      Object.assign(target, calm);
      context.clearRect(0, 0, width, height);
    }

    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateActivity();
    });
    const size = new ResizeObserver(resize);
    const drawer = new MutationObserver(updateActivity);
    if (menu) drawer.observe(menu, { attributes: true, attributeFilter: ['open'] });
    viewport.observe(hero);
    size.observe(hero);
    resize();
    hero.addEventListener('pointermove', move, { passive: true });
    hero.addEventListener('pointerleave', leave, { passive: true });
    window.addEventListener('scroll', queue, { passive: true });
    document.addEventListener('visibilitychange', updateActivity);

    return () => {
      viewport.disconnect();
      size.disconnect();
      drawer.disconnect();
      cancelAnimationFrame(frame);
      context.clearRect(0, 0, width, height);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', leave);
      window.removeEventListener('scroll', queue);
      document.removeEventListener('visibilitychange', updateActivity);
      delete hero.dataset.skyActive;
      delete hero.dataset.skyCanvas;
      hero.style.removeProperty('--sky-pointer-x');
      hero.style.removeProperty('--sky-pointer-y');
      hero.style.removeProperty('--sky-name-exit');
    };
  }, [heroRef, canvasRef, nameRef, motion, weather]);
}
