import { useRef, useState } from 'react';
import { Expand, X, ZoomIn, ZoomOut } from 'lucide-react';

export function ReportFigure({post}) {
  const dialog = useRef(null);
  const [zoom,setZoom] = useState(false);
  return <>
    <div className="iw-press">
      <div className="iw-roller" aria-hidden="true"><i/><i/></div>
      <button type="button" className="iw-figure" onClick={()=>dialog.current.showModal()} aria-label="Expand article diagram">
      <img src={post.heroImage} alt={post.title} width="1200" height="675" decoding="async" fetchPriority="high"/>
      <span><Expand size={17}/> View diagram</span>
      </button>
    </div>
    <dialog className="iw-lightbox" ref={dialog} aria-label="Article diagram" onClose={()=>setZoom(false)}>
      <div>
        <button onClick={()=>setZoom(!zoom)}>{zoom?<ZoomOut/>:<ZoomIn/>} {zoom?'Fit':'Zoom in'}</button>
        <button onClick={()=>dialog.current.close()}><X/> Close</button>
      </div>
      <div tabIndex={0} className="iw-pan" data-zoom={zoom}><img src={post.heroImage} alt={post.title}/></div>
    </dialog>
  </>;
}
