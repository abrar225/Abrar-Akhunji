import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { getAllBlogs } from '../lib/blogUtils';
import { writingEntries, writingIntro, writingTitle } from './writingContent';
import './sky-writing.css';

const notes = writingEntries(getAllBlogs());

// Perspective tilt adapted from Knackhound's original Motion Playbook collection.
// https://knackhound.vercel.app/playbook/classic-3d-card-tilt
function tiltCard(event) {
  if (event.pointerType !== 'mouse' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  card.style.setProperty('--writing-tilt-x', `${(0.5 - (event.clientY - rect.top) / rect.height) * 7}deg`);
  card.style.setProperty('--writing-tilt-y', `${((event.clientX - rect.left) / rect.width - 0.5) * 9}deg`);
}

function resetTilt(event) {
  event.currentTarget.style.removeProperty('--writing-tilt-x');
  event.currentTarget.style.removeProperty('--writing-tilt-y');
}

export default function HomeWriting({ motion }) {
  return <section id="writing" className="home-chapter home-writing" aria-labelledby="writing-title">
    <div className="patch-wide writing-board">
      <header className="writing-heading">
        <h2 id="writing-title">{writingTitle}</h2>
        <p>{writingIntro}</p>
      </header>
      <div className="writing-collage">
        <div className="writing-sketch" aria-hidden="true" />
        <div className="writing-thread" aria-hidden="true" />
        <ol className="home-articles" role="list">
          {notes.map(({ href, title, heroImage, date, dateLabel, readingTime }) => (
            <li key={href} onPointerMove={motion ? tiltCard : undefined} onPointerLeave={resetTilt}>
              <Link to={href} className="home-article">
                <div className="writing-cover">{heroImage && <img src={heroImage} alt="" loading="lazy" decoding="async" />}</div>
                <div className="home-article-copy">
                  <p className="writing-meta"><time dateTime={date}>{dateLabel}</time><span>{readingTime} min read</span></p>
                  <h3>{title}</h3>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </div>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <div className="writing-folder">
        <div className="writing-folder-back" aria-hidden="true" />
        <div className="writing-folder-middle" aria-hidden="true" />
        <Link to="/blog/" className="writing-archive">All writing <ArrowUpRight size={18} aria-hidden="true" /></Link>
      </div>
    </div>
  </section>;
}
