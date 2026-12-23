import { useEffect, useRef, useState } from 'react';
import { fragmentSource, sceneAt, vertexSource } from './gateShader';

const frameTime = 1000 / 30;

function build(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program, 0, 'corner');
  gl.linkProgram(program);
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const places = {};
  const place = name => (places[name] ??= gl.getUniformLocation(program, name));
  return {
    set(name, value) {
      if (Array.isArray(value)) gl[`uniform${value.length}f`](place(name), ...value);
      else gl.uniform1f(place(name), value);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

/** The live bay. It moves only while the desktop is in front and motion is allowed. */
export default function GateWallpaper({ hour, mist, moving }) {
  const canvas = useRef(null);
  const live = useRef(null);
  const wanted = useRef({ hour, mist, moving });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const surface = canvas.current;
    const gl = surface.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    let program;
    try {
      if (!gl) throw new Error('No WebGL');
      program = build(gl);
    } catch {
      setFailed(true);
      return;
    }
    let frame = 0;
    let last = 0;
    let clock = 40;
    let shownHour = wanted.current.hour;
    let shownMist = wanted.current.mist;
    let slow = 0;
    let quality = 1;
    const look = { x: 0, y: 0, toX: 0, toY: 0 };

    function resize() {
      const { clientWidth: width, clientHeight: height } = surface;
      if (!width || !height) return;
      const scale = Math.min(1, Math.sqrt(1_150_000 / (width * height))) * quality;
      surface.width = Math.max(2, Math.round(width * scale));
      surface.height = Math.max(2, Math.round(height * scale));
      gl.viewport(0, 0, surface.width, surface.height);
      queue();
    }

    function draw() {
      const { width, height } = surface;
      const { sun, ...colors } = sceneAt(shownHour);
      const shift = Math.min(.34, Math.max(0, .62 - width / height / 2)) * -1;
      for (const [name, value] of Object.entries(colors)) program.set(name, value);
      program.set('sun', [sun[0] * Math.min(1, width / height / 1.5), sun[1]]);
      program.set('size', [width, height]);
      program.set('time', clock);
      program.set('mist', shownMist);
      program.set('shift', shift);
      program.set('look', [look.x, look.y]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function paint(now) {
      frame = 0;
      const { hour: toHour, mist: toMist, moving: runs } = wanted.current;
      const passed = now - last;
      if (runs && passed < frameTime - 3) return queue();
      const dt = Math.min(.1, passed / 1000);
      last = now;
      if (runs) {
        clock += dt;
        // Go the short way round midnight.
        const gap = ((toHour - shownHour + 36) % 24) - 12;
        shownHour = (shownHour + gap * (1 - Math.exp(-dt * 2.6)) + 24) % 24;
        shownMist += (toMist - shownMist) * (1 - Math.exp(-dt * 2));
        look.x += (look.toX - look.x) * (1 - Math.exp(-dt * 2.4));
        look.y += (look.toY - look.y) * (1 - Math.exp(-dt * 2.4));
        // A struggling machine gets a softer picture before it gets a slower desktop.
        slow = passed > 62 && passed < 1000 ? slow + 1 : Math.max(0, slow - .25);
        if (slow > 14 && quality > .3) {
          slow = 0;
          quality *= .7;
          resize();
        }
      } else {
        shownHour = toHour;
        shownMist = toMist;
      }
      draw();
      if (runs) queue();
    }

    function queue() {
      if (!frame && !document.hidden) frame = requestAnimationFrame(paint);
    }

    function follow(event) {
      if (event.pointerType !== 'mouse') return;
      look.toX = event.clientX / innerWidth * 2 - 1;
      look.toY = 1 - event.clientY / innerHeight * 2;
    }

    function lost(event) {
      event.preventDefault();
      setFailed(true);
    }

    live.current = queue;
    const size = new ResizeObserver(resize);
    size.observe(surface);
    window.addEventListener('pointermove', follow, { passive: true });
    document.addEventListener('visibilitychange', queue);
    surface.addEventListener('webglcontextlost', lost);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener('pointermove', follow);
      document.removeEventListener('visibilitychange', queue);
      surface.removeEventListener('webglcontextlost', lost);
      live.current = null;
      program.dispose();
    };
  }, []);

  useEffect(() => {
    wanted.current = { hour, mist, moving };
    live.current?.();
  }, [hour, mist, moving]);

  return <div className="gg-wallpaper" data-still={failed || undefined} aria-hidden="true">
    {!failed && <canvas ref={canvas} />}
  </div>;
}
