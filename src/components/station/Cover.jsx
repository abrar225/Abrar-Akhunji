import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { postPath } from '../../lib/content/urls';
import { ScanLine, X } from 'lucide-react';
import { coverFor } from './instruments';

function aimLens(event) {
  if(event.pointerType!=='mouse') return;
  const tile=event.currentTarget;
  const rect=tile.getBoundingClientRect();
  tile.style.setProperty('--lens-x',100*(event.clientX-rect.left)/rect.width+'%');
  tile.style.setProperty('--lens-y',100*(event.clientY-rect.top)/rect.height+'%');
}

export default function Cover({post,motion}) {
  const { pathname, search } = useLocation();
  const [preview,setPreview] = useState(null);
  const [loaded,setLoaded] = useState(false);
  const design = coverFor(post);
  return <div className="iw-cover" data-color={design.color} data-preview={preview}
    style={{'--tilt':design.tilt+'deg'}}
    onPointerMove={motion?aimLens:undefined}
    onPointerEnter={e=>{if(e.pointerType==='mouse') setLoaded(true);}}
    onFocus={()=>setLoaded(true)}
    onPointerLeave={()=>{ if(preview===false) setPreview(null); }}
    onBlur={()=>{ if(preview===false) setPreview(null); }}>
    <Link tabIndex={-1} aria-hidden="true" to={postPath(post.slug)} state={{archive:pathname+search}}>
      <img alt="" className="iw-object" src={design.src} width="680" height="510" loading="lazy"/>
    </Link>
    {post.heroImage && <>
      {loaded && <img className="iw-preview" alt="" src={post.heroImage} decoding="async" />}
      <button type="button" aria-label={'Preview diagram for '+post.title}
        aria-pressed={Boolean(preview)} onClick={()=>{setLoaded(true);setPreview(!preview);}}>
        {preview?<X size={18}/>:<ScanLine size={18}/>}
      </button>
    </>}
  </div>;
}
