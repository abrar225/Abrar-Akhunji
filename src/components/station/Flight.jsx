import { useLayoutEffect, useRef } from 'react';
import { coverFor } from './instruments';

const clamp = n => Math.min(1,Math.max(0,n));
const marks = Array.from({length:120},(_,i)=>
  <path key={i} transform={'rotate('+i*3+')'} d={i%10===0?'M0 -245v19':i%5===0?'M0 -245v12':'M0 -245v6'}/>);

export function FrequencyDial({index, total}) {
  return <svg viewBox="-260 -260 520 520" className="iw-frequency" aria-hidden="true">
    <circle r="251" opacity=".3"/>
    <circle r="211" strokeDasharray="1 6"/>
    <circle r="181" opacity=".18"/>
    <g className="iw-turn">{marks}</g>
    <circle className="iw-scan" r="251" pathLength="100" strokeWidth="4"/>
    <g className="iw-hand" style={{rotate: (index*360/total)+'deg'}}>
      <path d="M-7 -258H7L0 -239Z" fill="currentColor"/>
      <circle cy="-222" r="4" fill="currentColor"/>
    </g>
  </svg>;
}

// Drive the lens, real camera and horizontal paper strips from the same scroll distance.
// Nothing intercepts wheel/touch input. The strip ends exactly when the stage unpins.
export function Flight({children, posts, motion, studio}) {
  const track = useRef(null);
  useLayoutEffect(()=>{
    const rail = track.current;
    const stage = rail.firstElementChild;
    const hero = stage.querySelector('.iw-hero');
    if (!motion) return;
    let frame = 0, last = -1, span, pin;
    function draw() {
      frame = 0;
      const p = span > 0 ? clamp((pin-rail.getBoundingClientRect().top)/span) : 0;
      if (p===last) return;
      last = p;
      const turn = clamp(p/.61);
      const iris = clamp((p-.35)/.36);
      const flight = clamp((p-.39)/.61);
      stage.style.setProperty('--turn',turn);
      stage.style.setProperty('--iris',iris);
      stage.style.setProperty('--flight',flight);
      stage.style.setProperty('--fade',1-clamp((p-.05)/.31));
      stage.dataset.archive = p>.63;
      hero.inert = p>.33;
      hero.dataset.skyActive = p<.64;
      studio.current?.scrub(turn);
    }
    function update() { if (!frame) frame = requestAnimationFrame(draw); }
    function measure() {
      span = rail.offsetHeight-stage.offsetHeight;
      pin = Math.min(0,document.documentElement.clientHeight-stage.offsetHeight);
      stage.style.top = pin+'px';
      draw();
    }
    const size = new ResizeObserver(measure);
    size.observe(rail);
    measure();
    window.addEventListener('scroll',update,{passive:true});
    return ()=>{
      window.removeEventListener('scroll',update);
      cancelAnimationFrame(frame);
      size.disconnect();
      for (const key of ['turn','iris','flight','fade']) stage.style.removeProperty('--'+key);
      delete stage.dataset.archive;
      stage.style.top='';
      hero.inert=false;
      delete hero.dataset.skyActive;
    };
  },[motion,studio]);
  return <div className="iw-track" ref={track}>
    <div className="iw-stage">
      {children}
      {motion && <div className="iw-film" aria-hidden="true">
        <div className="iw-reels">
          {[0,1,2].map(row=><div className="iw-reel" key={row}>
            {Array.from({length:7},(_,i)=>{
              const post = posts[(row*7+i)%posts.length];
              return <div className="iw-frame" key={i}>
                <small>IW / {String(row*7+i+1).padStart(2,'0')}</small>
                <img src={coverFor(post).src} alt=""/>
                <strong>{post.title.split(':')[0]}</strong>
              </div>;
            })}
          </div>)}
        </div>
        <div className="iw-film-name">The <em>archive</em></div>
      </div>}
    </div>
  </div>;
}

// An advancing wave of apertures, with staggered registration in the current sky inks.
export function Halftone() {
  const ref = useRef(null);
  useLayoutEffect(()=>{
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const css = getComputedStyle(canvas);
    const w=canvas.width=canvas.offsetWidth, h=canvas.height=canvas.offsetHeight;
    const step=Math.max(24,w/31);
    const colors=['--home-ink','--home-accent','--home-horizon'].map(name=>css.getPropertyValue(name));
    const start=performance.now();
    let frame;
    function draw(time) {
      const t=(time-start)/920;
      ctx.globalCompositeOperation='source-over';
      ctx.fillStyle=colors[0];
      ctx.fillRect(0,0,w,h);
      for (let pass=1;pass<=3;pass++) {
        if (pass===3) ctx.globalCompositeOperation='destination-out';
        else ctx.fillStyle=colors[pass];
        ctx.beginPath();
        for(let y=-step;y<h+step;y+=step) for(let x=-step;x<w+step;x+=step) {
          const dist=Math.hypot((x-w*.49)/w,(y-h*.48)/h);
          const wave=.055*Math.sin((x+y)/step*1.22-t*11);
          const r=step*.83*clamp((t+wave-.67*dist-.068*pass)*4.4);
          ctx.moveTo(x+r,y);
          ctx.arc(x,y,r,0,Math.PI*2);
        }
        ctx.fill();
      }
      if(t<1) frame=requestAnimationFrame(draw);
      else ctx.clearRect(0,0,w,h);
    }
    draw(start);
    return ()=>cancelAnimationFrame(frame);
  },[]);
  return <canvas className="iw-dots" ref={ref} aria-hidden="true"/>;
}
