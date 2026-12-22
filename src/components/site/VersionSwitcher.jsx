import { useEffect, useRef } from 'react';
import { bindVersions } from '../../../versions/disclosure';
import versions from '../../../versions/manifest.json';
import './version-switcher.css';

const entries = [...versions].reverse();
const currentVersion = entries.find(entry => entry.current).version;

export default function VersionSwitcher() {
  const disclosure = useRef(null);

  useEffect(() => bindVersions(disclosure.current), []);

  return (
    <details className="version-switcher" ref={disclosure} data-lenis-prevent="">
      <summary>Versions <b aria-hidden="true">v{currentVersion}</b></summary>
      <ul aria-label="Portfolio versions">
        {entries.map(({ version, slug, name, date, current }) => (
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
