import { useState } from 'react';
import { projects } from '../../../lib/projects';
import { homePortrait } from '../../../patchbay/homeContent';

const gallery = [
  { title: 'Abrar Akhunji', image: homePortrait.src },
  { title: 'Studio in Ahmedabad', image: '/assets/desk-room/projA.webp' },
  ...projects,
];
export default function PhotosApp() {
  const [index, setIndex] = useState(0);
  const photo = gallery[index];
  return (
    <div
      className="gg-photos"
      onKeyDown={(e) => {
        if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
          e.preventDefault();
          setIndex((index + (e.key === 'ArrowRight' ? 1 : -1) + gallery.length) % gallery.length);
        }
      }}
    >
      <img src={photo.image} alt={photo.imageAlt || photo.title} />
      <strong>{photo.title}</strong>
      <div>
        {gallery.map(({ title, image }, i) => (
          <button aria-pressed={index === i} key={title} onClick={() => setIndex(i)}>
            <img src={image} alt={title} />
          </button>
        ))}
      </div>
    </div>
  );
}
