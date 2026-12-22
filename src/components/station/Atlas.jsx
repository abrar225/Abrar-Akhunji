import { useRef, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Move, X, Scan } from 'lucide-react';
import { postPath } from '../../lib/content/urls';
import { coverFor } from './instruments';

export default function Atlas({posts,motion,openWithCloud}) {
  const columns = Math.ceil(Math.sqrt(posts.length));
  const center = (columns-1)/2;
  const modal = useRef(null);
  const board = useRef(null);
  const [open,setOpen] = useState(false);
  useEffect(()=>{
    if(!open) return;
    const view=board.current;
    const dialog=modal.current;
    dialog.showModal();
    view.scrollLeft=(view.scrollWidth-view.clientWidth)/2;
    view.scrollTop=(view.scrollHeight-view.clientHeight)/2;
    // Touch and trackpads already have native momentum. Only emulate it for mouse drags.
    let drag, frame, moved=false;
    const down=e=>{
      if(e.pointerType!=='mouse'||e.button!==0) return;
      cancelAnimationFrame(frame);
      moved=false;
      drag={x:e.clientX,y:e.clientY,time:e.timeStamp};
    };
    const move=e=>{
      if(!drag) return;
      const dx=drag.x-e.clientX,dy=drag.y-e.clientY;
      if(!moved && Math.hypot(dx,dy)<5) return;
      if(!moved) {
        view.setPointerCapture(e.pointerId);
        view.dataset.dragging='true';
        moved=true;
      }
      const dt=Math.max(8,e.timeStamp-drag.time);
      view.scrollBy(dx,dy);
      drag={x:e.clientX,y:e.clientY,time:e.timeStamp,vx:dx/dt,vy:dy/dt};
    };
    const release=e=>{
      if(!drag) return;
      delete view.dataset.dragging;
      const {vx,vy,time}=drag;
      drag=null;
      if(!motion||!moved||e.timeStamp-time>90||e.type==='pointercancel') return;
      let prev=performance.now();
      const coast=now=>{
        const speed=Math.exp(-(now-e.timeStamp)/175);
        const dt=Math.min(40,now-prev);
        prev=now;
        view.scrollBy(vx*speed*dt,vy*speed*dt);
        if(speed>.018) frame=requestAnimationFrame(coast);
      };
      frame=requestAnimationFrame(coast);
    };
    const click=e=>{if(moved && e.detail) e.preventDefault();};
    const focus=()=>cancelAnimationFrame(frame);
    view.addEventListener('pointerdown',down);
    view.addEventListener('pointermove',move);
    window.addEventListener('pointerup',release);
    window.addEventListener('pointercancel',release);
    view.addEventListener('click',click,true);
    view.addEventListener('focusin',focus);
    return ()=>{
      cancelAnimationFrame(frame);
      view.removeEventListener('pointerdown',down);
      view.removeEventListener('pointermove',move);
      window.removeEventListener('pointerup',release);
      window.removeEventListener('pointercancel',release);
      view.removeEventListener('click',click,true);
      view.removeEventListener('focusin',focus);
    };
  },[open,motion]);

  return <>
    <button className="iw-explore" onClick={()=>setOpen(true)}><Scan size={18}/> Explore canvas</button>
    <dialog ref={modal} className="iw-atlas" aria-labelledby="iw-atlas-title" onClose={()=>setOpen(false)}>
      <header>
        <h2 id="iw-atlas-title">Article canvas</h2>
        <span><Move size={17}/> Drag to explore · {posts.length} articles</span>
        <button onClick={()=>modal.current.close()} aria-label="Close canvas"><X/></button>
      </header>
      <div ref={board} className="iw-panels" data-pan-click="" tabIndex={0} aria-label="Browse articles in two dimensions">
        {open && <div className="iw-map" style={{'--cols':columns}}>
          {posts.map((post,i)=>{
            const art=coverFor(post);
            return <Link key={post.slug} to={postPath(post.slug)} draggable="false"
              onClick={event=>{
                if (event.defaultPrevented || event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                modal.current.close();
                openWithCloud(postPath(post.slug));
              }}
              style={{'--tilt':art.tilt+'deg','--dist':Math.abs(i%columns-center)+Math.abs(Math.floor(i/columns)-center)}}>
              <span>{post.date} · {post.readingTime} min</span>
              <img alt="" draggable="false" src={art.src}/>
              <strong>{post.title}</strong>
            </Link>;
          })}
        </div>}
      </div>
    </dialog>
  </>;
}
