import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, ChevronLeft, ChevronRight, Mail, RotateCcw, Radio } from 'lucide-react';
import { postPath } from '../../lib/content/urls';
import { editionDate } from '../../lib/content/blogEdition';
import { skyLabels } from '../../patchbay/skyWeather';

import SkyBackdrop from '../../patchbay/SkyBackdrop';
import '../../patchbay/sky-hero.css';
import { Flight, FrequencyDial, Halftone } from './Flight';
import Atlas from './Atlas';

function firstVisit() {
  try {
    return !location.hash && !location.search && !navigator.connection?.saveData && !sessionStorage.getItem('iw-intro');
  } catch { return false; }
}

function Terminal({post, index, motion, intro, engine, onTune}) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [studio, setStudio] = useState(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!motion || navigator.connection?.saveData) return;
    let closed = false, device;
    function fallback() {
      device?.destroy();
      device = null;
      engine.current = null;
      setStudio(null);
    }
    import('./animate').then(({startStation}) => {
      if (closed) return;
      device = startStation(canvas, fallback);
      engine.current = device;
      device.scrub(Number(canvas.closest('.iw-stage').style.getPropertyValue('--turn')));
      setStudio(device);
    }).catch(() => { if (!closed) fallback(); });
    return () => {
      closed = true;
      fallback();
    };
  }, [motion,engine]);
  useEffect(() => { studio?.setReport(post, index); }, [studio,post,index]);
  useEffect(() => {
    if (intro) studio?.play((performance.now()-intro)/1000);
    else studio?.finish();
  }, [studio,intro]);
  return <div className="iw-device" aria-hidden="true" data-cursor="Tune" data-renderer={studio?"webgl":"poster"}
    onPointerDown={e=>{
      if(e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = e.clientX;
    }}
    onPointerMove={e=>{
      if(drag.current!==null) studio?.tilt((e.clientX-drag.current)/180,0);
      else if(e.pointerType==='mouse') {
        const rect=e.currentTarget.getBoundingClientRect();
        studio?.tilt((e.clientX-rect.left)/rect.width-.5,(e.clientY-rect.top)/rect.height-.5);
      }
    }}
    onPointerLeave={()=>studio?.tilt(0,0)}
    onPointerUp={e=>{
      studio?.tilt(0,0);
      if(drag.current === null) return;
      const dx = e.clientX-drag.current;
      drag.current=null;
      if (Math.abs(dx) > 10) onTune(dx > 0 ? -1 : 1);
      else onTune(1);
    }}
    onPointerCancel={()=>{ drag.current=null; studio?.tilt(0,0); }}>
    <img hidden={!!studio} src="/assets/station/station.webp" width="1260" height="1050" alt="" draggable="false" fetchPriority="high" />
    <canvas ref={ref} style={{opacity:studio?1:0}} />
  </div>;
}

export default function Station({posts, sky, openWithCloud}) {
  const engine = useRef(null);
  const [index,setIndex] = useState(0);
  const [intro,setIntro] = useState(()=>sky.motion && firstVisit() ? performance.now() : 0);
  const reports = posts.slice(0,5);
  const post = reports[index];
  const today = editionDate(new Date());
  useEffect(()=>{
    if (!intro) return;
    try { sessionStorage.setItem('iw-intro','seen'); } catch { /* optional storage */ }
    const stop = () => setIntro(0);
    const keys = e => { if(['Escape','Tab','/'].includes(e.key)) stop(); };
    const timer = setTimeout(stop,4600);
    window.addEventListener('keydown',keys);
    window.addEventListener('scroll',stop,{passive:true});
    window.addEventListener('wheel',stop,{passive:true});
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener('keydown',keys);
      window.removeEventListener('scroll',stop);
      window.removeEventListener('wheel',stop);
    };
  },[intro]);
  function tune(delta) {
    setIntro(0);
    setIndex(i=>(i+delta+reports.length)%reports.length);
  }
  const playing = sky.motion && Boolean(intro);
  return <Flight studio={engine} posts={posts} motion={sky.motion}>
    <header className="iw-hero" data-weather={sky.scene} data-motion={sky.motion?'on':'off'} data-playing={playing}>
    <SkyBackdrop/>
    <div className="iw-wrap">
      <div className="iw-strip">
        <span><Radio size={21} aria-hidden="true"/> <time dateTime={today.day}>{today.label}</time> <span className="iw-weather"> / {skyLabels[sky.scene]}</span></span>
        <a href="#newsletter" className="iw-subscribe" onClick={()=>setIntro(0)}><Mail size={16}/> Subscribe</a>
      </div>
      <div className="iw-front">
        <div className="iw-copy">
          <h1>Inference <span>Weather<svg aria-hidden="true" viewBox="0 0 430 35"><path d="M3 29 Q142 2 420 9 Q435 10 385 14 L265 29" /></svg></span></h1>
          <p>AI systems explained by Abrar Akhunji.</p>
          <section className="iw-report" key={post.slug} aria-live="polite" aria-label="Featured article">
            <div className="iw-meta">{index===0?'Latest report':editionDate(new Date(post.date+'T00:00:00')).label} <span>/</span> {post.readingTime} min read</div>
            <h2><Link to={postPath(post.slug)} className="desk-feature-link" data-cursor="Read">{post.title} <ArrowUpRight aria-hidden="true"/></Link></h2>
          </section>
        </div>
        <div className="iw-rig">
          <FrequencyDial index={index} total={reports.length}/>
          <Terminal engine={engine} post={post} index={index} motion={sky.motion} intro={playing?intro:0} onTune={tune}/>
          <div className="iw-tune">
            <button aria-label="Newer report" onClick={()=>tune(-1)}><ChevronLeft size={20}/></button>
            <span>Report {index+1} / {reports.length}</span>
            <button aria-label="Older report" onClick={()=>tune(1)}><ChevronRight size={20}/></button>
          </div>
        </div>
      </div>
      {sky.motion && <button className="iw-replay" onClick={()=>{
        if(playing) setIntro(0);
        else { setIndex(0); setIntro(performance.now()); }
      }}>{playing?'Skip intro':<><RotateCcw size={14}/> Replay</>}</button>}
    </div>
    {playing && <Halftone/>}
    </header>
    <div className="iw-wrap iw-navigate">
      <a href="#articles" onClick={()=>setIntro(0)}><ArrowDown size={18}/> Browse all {posts.length} articles</a>
      <svg aria-hidden="true" viewBox="0 0 420 18" preserveAspectRatio="none">
        <path d="M0 9H145q4 0 8 -4t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0Q277 9 281 9H420"/>
      </svg>
      <Atlas openWithCloud={openWithCloud} posts={posts} motion={sky.motion}/>
    </div>
  </Flight>;
}
