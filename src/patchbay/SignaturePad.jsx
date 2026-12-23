import { useEffect, useImperativeHandle, useRef, useState } from 'react';

const sheet = { width: 560, height: 180 };

function draw(context, strokes, width, height) {
  context.strokeStyle = '#16306b';
  context.lineCap = context.lineJoin = 'round';
  for (const stroke of strokes) {
    stroke.forEach((point, index) => {
      const from = stroke[index - 1] ?? point;
      const before = stroke[index - 2] ?? from;
      context.lineWidth = point.weight * width / sheet.width;
      context.beginPath();
      context.moveTo((before.x + from.x) / 2 * width, (before.y + from.y) / 2 * height);
      context.quadraticCurveTo(from.x * width, from.y * height, (from.x + point.x) / 2 * width, (from.y + point.y) / 2 * height);
      context.stroke();
    });
  }
}

export default function SignaturePad({ ref, label }) {
  const canvas = useRef(null);
  const strokes = useRef([]);
  const active = useRef(null);
  const [signed, setSigned] = useState(false);

  function paint() {
    const pad = canvas.current;
    const { clientWidth: width, clientHeight: height } = pad;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (pad.width !== Math.round(width * ratio)) pad.width = Math.round(width * ratio);
    if (pad.height !== Math.round(height * ratio)) pad.height = Math.round(height * ratio);
    const context = pad.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    draw(context, strokes.current, width, height);
  }

  function clear() {
    strokes.current = [];
    setSigned(false);
    paint();
  }

  useImperativeHandle(ref, () => ({
    clear,
    image() {
      if (!strokes.current.length) return '';
      const copy = document.createElement('canvas');
      Object.assign(copy, sheet);
      const context = copy.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, sheet.width, sheet.height);
      draw(context, strokes.current, sheet.width, sheet.height);
      return copy.toDataURL('image/png');
    },
  }));

  useEffect(() => {
    const size = new ResizeObserver(paint);
    size.observe(canvas.current);
    return () => size.disconnect();
  }, []);

  function place(event) {
    const box = canvas.current.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, time: event.timeStamp };
  }

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.current.setPointerCapture(event.pointerId);
    const point = { ...place(event), weight: 3.6 };
    active.current = [point, { ...point, x: point.x + .001 }];
    strokes.current.push(active.current);
    setSigned(true);
    paint();
  }

  function move(event) {
    const stroke = active.current;
    if (!stroke) return;
    const last = stroke.at(-1);
    const point = place(event);
    const distance = Math.hypot((point.x - last.x) * sheet.width, (point.y - last.y) * sheet.height);
    if (distance < 2) return;
    // Quick strokes run thinner, like a pen.
    const target = Math.max(1.7, 4.4 - distance / Math.max(6, point.time - last.time) * 1.6);
    stroke.push({ ...point, weight: last.weight + (target - last.weight) * .35 });
    paint();
  }

  function end() { active.current = null; }

  return <div className="post-signature">
    <div className="post-signature-head"><span id="signature-label">{label}</span>
      {signed && <button type="button" onClick={clear}>Clear signature</button>}</div>
    <canvas ref={canvas} role="img" aria-labelledby="signature-label" data-cursor="Sign"
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
  </div>;
}
