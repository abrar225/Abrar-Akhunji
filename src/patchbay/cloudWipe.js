// Standalone so the historical builds can use the same shader without shipping
// a second copy of Three. The triangle covers the viewport with no seam.
const vertex = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    uv = position * .5 + .5;
    gl_Position = vec4(position, 0., 1.);
  }
`;

const fragment = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 uv;
  uniform float progress, aspect, rain, night;
  uniform vec3 horizon, paper, blue, highlight;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
               mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  float vapour(vec2 p) {
    mat2 turn = mat2(1.68,1.28,-1.28,1.68);
    float n = .54 * noise(p);
    p = turn*p + 8.;
    n += .27 * noise(p);
    p = turn*p - 3.;
    n += .13 * noise(p);
    return n + .06 * noise(turn*p);
  }
  void main() {
    vec2 p = vec2(uv.x * aspect, uv.y);
    float t = progress;
    // Three depths of cloud driven by one upward travelling front.
    vec2 wind = vec2(t * -.48, t * -1.35);
    float n = vapour(p*vec2(3.4,4.6)+wind);
    float curl = vapour(p*vec2(8.,12.) + wind*2.6 + 2.1*n);
    float ridge = uv.y + .36*(n-.5) + .105*(curl-.5) + .076*(uv.x-.5);
    float head = mix(-.39,1.39,min(2.*t,1.));
    float tail = mix(-.39,1.39,max(2.*t-1.,0.));
    float distanceIn = min(head-ridge,ridge-tail);
    float veil = smoothstep(-.065,.09,distanceIn);
    float body = smoothstep(.002,.035,distanceIn);
    float rim = 1.-smoothstep(.025,.145,distanceIn);

    vec3 sky = mix(paper, blue, smoothstep(-.28,1.2,uv.y)*.92);
    vec2 light = (uv-vec2(.72,.39+t*.39))*vec2(aspect,1.);
    float sun = length(light);
    float disc = 1.-smoothstep(.058,.061,sun);
    if (night > 0.) {
      disc *= smoothstep(.047,.05,length(light-vec2(.022,.016)));
      vec2 cell = (p-vec2(0.,t*.075))*42.;
      float star = smoothstep(.962,1.,hash(floor(cell))) * (1.-smoothstep(.0,.068,length(fract(cell)-.5)));
      sky = mix(sky,highlight,star*.9);
    }
    sky = mix(sky,highlight,.32*exp(-7.*sun) + .67*disc);
    float banks = smoothstep(.31,.69,n+.29*(curl-.5)+.32*(.5-uv.y));
    vec3 cloud = mix(horizon,paper,smoothstep(.25,.73,curl));
    vec3 color = mix(sky,cloud,banks);
    color = mix(color,highlight, rim*(.55+.36*curl));
    color = mix(color,horizon,(1.-body)*.58);
    color += (.013 + .018*night)*(hash(gl_FragCoord.xy)-.5);
    if (rain > 0.) {
      vec2 drop = fract((p+vec2(p.y*.23,t*1.7))*vec2(116.,14.));
      color = mix(color,highlight,.22*(1.-smoothstep(.0,.12,drop.x))*smoothstep(.1,.99,drop.y));
    }
    gl_FragColor = vec4(color,veil);
  }
`;

function renderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha:true, antialias:false, depth:false, premultipliedAlpha:false });
  if (!gl) return null;
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER, vertex);
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  const attribute = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(attribute);
  gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
  const uniform = key => gl.getUniformLocation(program, key);
  const progress = uniform('progress');
  function color(key, hex) {
    const rgb = parseInt(hex.slice(1),16);
    gl.uniform3f(uniform(key),(rgb >> 16)/255,((rgb >> 8)&255)/255,(rgb&255)/255);
  }
  return {
    prepare(host) {
      const ratio = Math.min(1, 1152/innerWidth, 820/innerHeight);
      canvas.width = Math.round(innerWidth * ratio);
      canvas.height = Math.round(innerHeight * ratio);
      gl.viewport(0,0,canvas.width,canvas.height);
      const palette = getComputedStyle(host);
      const scene = host.dataset.skyScene || '';
      const theme = document.documentElement.classList;
      const dark = scene ? /night|moonlight/.test(scene) : theme.contains('dark') ||
        (!theme.contains('light') && matchMedia('(prefers-color-scheme: dark)').matches);
      const wet = scene.startsWith('rainy');
      gl.uniform1f(uniform('aspect'), innerWidth/innerHeight);
      gl.uniform1f(uniform('night'), Number(dark));
      gl.uniform1f(uniform('rain'), Number(wet));
      color('horizon',palette.getPropertyValue('--home-horizon').trim() || (dark ? '#263f61' : '#c5e5f8'));
      color('paper',palette.getPropertyValue('--home-paper').trim() || (dark ? '#142643' : '#edf6fc'));
      color('blue',dark ? '#101f3d' : wet ? '#7894ae' : '#6bafe6');
      color('highlight',dark ? '#94bce0' : '#f7fbff');
    },
    paint(value) {
      gl.uniform1f(progress, value);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

const arrivalKey = 'patchbay:arrival';
export function depart(href) {
  try { sessionStorage.setItem(arrivalKey, JSON.stringify([new URL(href, location.href).pathname, Date.now()])); }
  catch { /* Version links work without storage. */ }
  location.assign(href);
}

export function createCloudWipe(canvas, enabled) {
  let graphics, current;
  const canPlay = () => enabled() && !document.hidden;
  function stop(commit = false) {
    if (!current) return;
    const { frame, timeout, pending } = current;
    current = null;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    canvas.hidden = true;
    delete canvas.dataset.phase;
    if (commit) pending?.();
  }

  function animate(start, end, duration, done) {
    const job = current;
    const begin = performance.now();
    function tick(now) {
      if (job !== current) return;
      if (!canPlay()) return stop(true);
      const t = Math.max(0, Math.min(1,(now - begin)/duration));
      // Ease toward the fully opaque midpoint, then accelerate out of it.
      const eased = t*t*(3-2*t);
      try { graphics.paint(start + (end - start)*eased); }
      catch { stop(true); return; }
      if (t < 1) job.frame = requestAnimationFrame(tick);
      else done();
    }
    job.frame = requestAnimationFrame(tick);
  }

  function reveal() {
    if (!current || canvas.dataset.phase !== 'hold') return;
    clearTimeout(current.timeout);
    canvas.dataset.phase = 'reveal';
    animate(.5,1,440,stop);
  }
  function prepare(value) {
    stop();
    if (!canPlay() || graphics === null) return false;
    try {
      graphics ??= renderer(canvas);
      if (!graphics) return false;
      graphics.prepare(canvas.parentElement);
      graphics.paint(value);
    } catch {
      graphics?.dispose();
      graphics = null;
      return false;
    }
    canvas.hidden = false;
    current = {};
    return true;
  }
  function enter() {
    if (canvas.dataset.phase === 'hold') return reveal();
    if (!prepare(.5)) return;
    canvas.dataset.phase = 'hold';
    reveal();
  }
  function cover(commit) {
    if (!prepare(0)) return commit();
    current.pending = commit;
    canvas.dataset.phase = 'cover';
    current.timeout = setTimeout(() => stop(true), 1850);
    animate(0,.5,395,() => {
      canvas.dataset.phase = 'hold';
      current.pending = null;
      clearTimeout(current.timeout);
      current.timeout = setTimeout(reveal, 950);
      commit();
    });
  }

  function onHidden() { if (document.hidden) stop(true); }
  function onPageHide() { stop(); }
  function lost() { stop(true); graphics = null; }
  canvas.addEventListener('webglcontextlost',lost);
  document.addEventListener('visibilitychange',onHidden);
  window.addEventListener('pagehide',onPageHide);

  // Defer consuming the marker until after StrictMode's mount cleanup.
  const arrival = requestAnimationFrame(() => {
    try {
      const marker = sessionStorage.getItem(arrivalKey);
      if (!marker) return;
      sessionStorage.removeItem(arrivalKey);
      const [path, time] = JSON.parse(marker);
      if (!current && path === location.pathname && Date.now()-time < 10000) enter();
    } catch { /* No persistent storage. */ }
  });
  return { cover, reveal, enter, stop,
    dispose() {
      cancelAnimationFrame(arrival);
      stop();
      canvas.removeEventListener('webglcontextlost',lost);
      document.removeEventListener('visibilitychange',onHidden);
      window.removeEventListener('pagehide',onPageHide);
      graphics?.dispose();
    },
  };
}
