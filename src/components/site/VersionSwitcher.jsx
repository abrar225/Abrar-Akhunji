import { useEffect, useRef } from 'react';
import versions from '../../../versions/manifest.json';
import './version-switcher.css';

export default function VersionSwitcher() {
  const disclosure = useRef(null);

  useEffect(() => {
    const control = disclosure.current;
    const closeOutside = event => {
      if (!control.contains(event.target)) control.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  return (
    <details className="version-switcher" ref={disclosure} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }} onKeyDown={event => {
      if (event.key !== 'Escape' || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector('summary').focus();
    }}>
      <summary>Versions</summary>
      <ul aria-label="Portfolio versions">
        {versions.toReversed().map(({ version, slug, name, date, current }) => (
          <li key={slug}>
            <a href={current ? '/' : `/versions/${slug}/`} aria-current={current ? 'true' : undefined}>
              <span>v{version} · {name}</span>
              <small>{date.slice(0, 4)} · {current ? 'Current' : 'Archived'}</small>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
