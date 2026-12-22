import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Cpu, Folder, Radio, Search, Sparkles } from 'lucide-react';
import { searchSpotlight } from '../WindowManager';

const ICONS = {
  app: Sparkles,
  project: Folder,
  cert: Award,
  skill: Cpu,
  post: Radio,
};

function SpotlightDialog({ onClose, onSelect, data }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  const results = useMemo(() => searchSpotlight(query, data), [query, data]);
  const safeIndex = Math.min(activeIndex, Math.max(0, results.length - 1));

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    inputRef.current
      ?.closest('[role=dialog]')
      ?.querySelector('[aria-selected=true]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [safeIndex]);
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results[safeIndex]) {
      e.preventDefault();
      onSelect(results[safeIndex]);
      onClose();
    }
  }

  return (
    <div
      className="gg-spotlight-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gg-spotlight" role="dialog" aria-modal="true" aria-label="Search or Ask">
        <div className="gg-spotlight-input">
          <Search size={18} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search apps, projects and writing…"
            aria-label="Search or Ask"
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="gg-spotlight-list" role="listbox">
          {results.length === 0 ? (
            <li className="gg-spotlight-empty">No matching apps, builds, or notes.</li>
          ) : (
            results.map((item, i) => {
              const Icon = ICONS[item.type] || Sparkles;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === safeIndex}
                    data-active={i === safeIndex}
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.subtitle}</span>
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

export default function Spotlight({ open, onClose, onSelect, data }) {
  if (!open) return null;
  return <SpotlightDialog onClose={onClose} onSelect={onSelect} data={data} />;
}
