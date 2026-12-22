import { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  ArrowUpRight,
  BookOpen,
  Check,
  Coffee,
  Disc3,
  FileText,
  Radio,
  Headphones,
  Keyboard,
  LampDesk,
  Mail,
  Monitor,
  X,
} from 'lucide-react';
import { RESUME, EMAIL, featuredProjects, projectPath } from '../../lib/projects';

// Rectangles in the square chair render. Only the screen needs a full perspective transform.
const objects = [
  {
    id: 'lamp',
    title: 'Desk lamp',
    hint: 'Switch the light',
    icon: LampDesk,
    rect: [25.7, 49.4, 8.4, 15],
    cue: 'switch',
  },
  {
    id: 'record',
    title: 'Strick9',
    hint: 'Original recordings',
    icon: Disc3,
    rect: [57.7, 24.8, 10.8, 13.7],
    app: 'music',
    args: { library: 0 },
    label: 'Play Strick9 in Music',
  },
  {
    id: 'camera',
    title: 'Film camera',
    hint: 'Browse photos',
    icon: Aperture,
    rect: [17.2, 60.9, 7.5, 6.8],
    app: 'photos',
    cue: 'shutter',
  },
  {
    id: 'notes',
    title: 'Field notes',
    hint: 'Read the journal',
    icon: BookOpen,
    rect: [27.5, 63.9, 10.2, 3.6],
    app: 'weather',
  },
  {
    id: 'mac',
    title: 'Mac mini',
    hint: 'System settings',
    icon: Monitor,
    rect: [56.1, 59.1, 5.6, 3.1],
    app: 'settings',
    label: 'Mac mini specifications',
  },
  {
    id: 'keys',
    title: 'Keyboard',
    hint: 'Open Terminal',
    icon: Keyboard,
    rect: [43.2, 63.2, 13.1, 3.3],
    app: 'terminal',
    cue: 'key',
  },
  {
    id: 'headphones',
    title: 'Headphones',
    hint: 'My inspirations',
    icon: Headphones,
    rect: [74.1, 60.2, 10.7, 5.8],
    app: 'music',
    args: { library: 2 },
  },
  {
    id: 'cup',
    title: 'Coffee break',
    hint: 'Play in Arcade',
    icon: Coffee,
    rect: [68.6, 60.4, 5.1, 5.5],
    app: 'games',
  },
  {
    id: 'paper',
    title: 'Studio notes',
    hint: 'Résumé and projects',
    icon: FileText,
    rect: [15, 39.7, 9.1, 10.7],
    cue: 'pop',
  },
  {
    id: 'pens',
    title: 'Pencil cup',
    hint: 'Write an email',
    icon: Mail,
    rect: [79.5, 47.3, 3.1, 7.1],
    app: 'mail',
  },
  {
    id: 'radio',
    title: 'Stereo',
    hint: 'Ambient music',
    icon: Radio,
    rect: [0, 49, 11.6, 8.5],
    app: 'music',
    args: { library: 3 },
  },
];

export function StudioObjects({ onObject, highlight, found, lit }) {
  const first = useRef(null);
  useEffect(() => {
    // Cropped objects remain available in Explore without invisible tab stops.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) entry.target.inert = entry.intersectionRatio < 0.4;
      },
      { threshold: 0.4 },
    );
    first.current.parentElement.querySelectorAll('.studio-object').forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
  return objects.map((item) => {
    const [x, y, w, h] = item.rect;
    const title = item.id === 'lamp' ? (lit ? 'Turn lamp off' : 'Turn lamp on') : item.label || item.hint;
    return (
      <button
        key={item.id}
        ref={item === objects[0] ? first : null}
        className={'studio-object studio-' + item.id}
        style={{ left: x + '%', top: y + '%', width: w + '%', height: h + '%' }}
        aria-label={title}
        data-cue={item.cue || 'open'}
        data-found={found.includes(item.id)}
        data-highlight={highlight}
        onClick={() => onObject(item)}
      >
        <span aria-hidden="true">{item.id === 'lamp' ? title : item.hint}</span>
      </button>
    );
  });
}

export function StudioSheet({ profile, close, onObject, found, lit }) {
  const sheet = useRef(null);
  useEffect(() => {
    const node = sheet.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className="studio-sheet"
      ref={sheet}
      aria-labelledby="studio-sheet-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <article>
        <header>
          <div>
            <span>
              {profile ? 'Ahmedabad, India' : found.length + ' of ' + objects.length + ' discovered'}
            </span>
            <h2 id="studio-sheet-title">{profile ? 'Abrar Akhunji' : 'Explore the studio'}</h2>
          </div>
          <button aria-label="Close panel" onClick={close} data-cue="close">
            <X size={19} />
          </button>
        </header>
        {profile ? (
          <>
            <p>
              AI &amp; full-stack engineer. I build developer tools and applications that run AI on your own
              machine.
            </p>
            <div className="studio-links">
              <a href={RESUME} target="_blank" rel="noreferrer">
                <FileText size={16} /> Open résumé
              </a>
              <a href={'mailto:' + EMAIL}>
                <Mail size={16} /> Email me
              </a>
            </div>
            <h3>Selected work</h3>
            {featuredProjects.map((p) => (
              <a
                key={p.slug}
                className="studio-work"
                href={projectPath(p.slug)}
                target="_blank"
                rel="noreferrer"
              >
                <img src={p.image} alt="" />
                <div>
                  <b>{p.title}</b>
                  <span>{p.summary}</span>
                </div>
                <ArrowUpRight size={17} />
              </a>
            ))}
          </>
        ) : (
          <div className="studio-index">
            {objects.map((item) => (
              <button key={item.id} onClick={() => onObject(item)} data-cue={item.cue || 'open'}>
                <item.icon size={20} />
                <div>
                  <b>{item.title}</b>
                  <span>{item.id === 'lamp' ? (lit ? 'Turn off' : 'Turn on') : item.hint}</span>
                </div>
                {found.includes(item.id) && <Check size={15} aria-label="Discovered" />}
              </button>
            ))}
          </div>
        )}
      </article>
    </dialog>
  );
}

const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});
const calendar = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Asia/Kolkata',
});
export function StudioClock({ moving, company }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="studio-boot">
      <span>{calendar.format(now)}</span>
      <time>{clock.format(now)}</time>
      <div className="studio-user">
        <img alt="" src="/favicon.svg" />
        <b>{company ? 'Welcome, ' + company : 'Abrar Akhunji'}</b>
      </div>
      {moving && <i />}
    </div>
  );
}

export function StudioCount({ found }) {
  return (
    <>
      {found.length}/{objects.length}
    </>
  );
}
