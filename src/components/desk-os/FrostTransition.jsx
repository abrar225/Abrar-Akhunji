import { useEffect, useRef } from 'react';

function drawCrystal(ctx, x, y, r, angle, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#e8f6ff';
  ctx.fillStyle = 'rgba(220, 244, 255, 0.24)';
  ctx.lineWidth = Math.max(1, r * 0.11);

  // Six-pointed ice crystal prism
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(px, py);
    const branch = r * 0.34;
    const bx = px * 0.62;
    const by = py * 0.62;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.62) * branch, by + Math.sin(a + 0.62) * branch);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.62) * branch, by + Math.sin(a - 0.62) * branch);
  }
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const px = Math.cos(a) * r * 0.38;
    const py = Math.sin(a) * r * 0.38;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function FrostSnowLayer({ active = true, density = 42, intensity = 0.72 }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frame = 0;
    let width = 1;
    let height = 1;
    let last = 0;
    const flakes = Array.from({ length: density }, (_, i) => ({
      x: (i * 0.618034) % 1,
      y: (i * 0.414214) % 1,
      r: 2.2 + (i % 6) * 1.45,
      speed: 24 + (i % 7) * 9,
      drift: ((i % 5) - 2) * 8,
      spin: ((i % 3) - 1) * 0.42,
      angle: i * 0.9,
      crystal: i % 3 === 0,
      alpha: (0.28 + (i % 4) * 0.14) * intensity,
    }));

    function resize() {
      const parent = canvas.parentElement;
      width = Math.max(1, parent?.clientWidth || window.innerWidth);
      height = Math.max(1, parent?.clientHeight || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function tick(now) {
      if (document.hidden) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += (f.speed * dt) / height;
        f.x += (Math.sin(now * 0.0005 + f.angle) * 10 + f.drift) * (dt / width);
        f.angle += f.spin * dt;
        if (f.y > 1.05) {
          f.y = -0.05;
          f.x = (f.x + 0.37) % 1;
        }
        if (f.x < -0.05) f.x = 1.05;
        if (f.x > 1.05) f.x = -0.05;

        const px = f.x * width;
        const py = f.y * height;
        if (f.crystal) {
          drawCrystal(ctx, px, py, f.r * 1.4, f.angle, f.alpha);
        } else {
          ctx.fillStyle = `rgba(232, 246, 255, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(px, py, f.r * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      frame = requestAnimationFrame(tick);
    }

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement || document.body);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [active, density, intensity]);

  return <canvas ref={ref} className="gg-frost-snow" aria-hidden="true" />;
}
