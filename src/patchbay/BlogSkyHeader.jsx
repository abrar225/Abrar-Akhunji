import { useRef } from 'react';
import SkyBackdrop from './SkyBackdrop';
import { useSkyMotion } from './useSkyMotion';

export default function BlogSkyHeader({ className, children, sky }) {
  const header = useRef(null);
  const canvas = useRef(null);
  useSkyMotion(header, canvas, null, sky.motion, sky.scene);

  return (
    <header className={`blog-sky-header ${className}`} ref={header}
      data-weather={sky.scene} data-motion={sky.motion ? 'on' : 'off'}>
      <SkyBackdrop canvas={canvas} />
      <div className="blog-sky-copy">{children}</div>
    </header>
  );
}
