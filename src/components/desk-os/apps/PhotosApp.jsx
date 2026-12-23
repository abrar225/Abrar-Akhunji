import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { projects } from '../../../lib/projects';
import { homePortrait } from '../../../patchbay/homeContent';

const gallery = [
  { title: 'Abrar Akhunji', image: homePortrait.src },
  { title: 'Studio in Ahmedabad', image: '/assets/desk-room/projA.webp' },
  ...projects,
];

export default function PhotosApp() {
  const [index, setIndex] = useState(0);
  const strip = useRef(null);
  const photo = gallery[index];
  const step = (by) => setIndex((index + by + gallery.length) % gallery.length);

  useEffect(() => {
    const track = strip.current;
    const frame = track.children[index];
    track.scrollTo({ left: frame.offsetLeft - (track.clientWidth - frame.offsetWidth) / 2 });
  }, [index]);

  return (
    <div className="gg-photos" onKeyDown={(event) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      step(by);
    }}>
      <figure>
        <img key={photo.image} src={photo.image} alt={photo.imageAlt || photo.title} />
        <figcaption>{photo.title}</figcaption>
        <button type="button" aria-label="Previous photo" onClick={() => step(-1)}><ArrowLeft size={20} aria-hidden="true" /></button>
        <button type="button" aria-label="Next photo" onClick={() => step(1)}><ArrowRight size={20} aria-hidden="true" /></button>
      </figure>
      <div className="gg-filmstrip" ref={strip}>
        {gallery.map(({ title, image }, position) => (
          <button type="button" aria-pressed={index === position} key={title} onClick={() => setIndex(position)}><img src={image} alt={title} /></button>
        ))}
      </div>
    </div>
  );
}
