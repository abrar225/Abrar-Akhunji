import { skyLabels } from './skyWeather';

export function SkyMasthead({ label, scene, className = '' }) {
  return <div className={`climb-strip ${className}`.trim()}>
    <span>{label}</span><span className="inner-sky-location">Ahmedabad, India</span>
    <i aria-hidden="true" /><span>Sky: {skyLabels[scene]}</span>
  </div>;
}

export function ChapterDock({ className, label, chapters, active, hidden, renderLabel, onNavigate, children }) {
  return <nav className={`climb-dock ${className || ''}`.trim()} aria-label={label} hidden={hidden}>
    {chapters.map(([id, title], index) => <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}
      onClick={onNavigate ? event => onNavigate(event, id) : undefined}>
      {renderLabel ? renderLabel(id, title, index) : title}
    </a>)}
    {children}
  </nav>;
}
