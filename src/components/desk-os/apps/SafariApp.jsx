import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Clock, ExternalLink, Plus, Star, X } from 'lucide-react';
import versions from '../../../../versions/manifest.json';
import { projects } from '../../../lib/projects';

const favorites = [
  ['Work', '/work/'],
  ['Writing', '/blog/'],
  ['About', '/about/'],
  ['Fixo Flow', 'https://fixoflow.tech/'],
  ['PacketLark', 'https://abrar225.github.io/packetlark/'],
  ['Get Vanished', 'https://get-vanished.firehox.com/'],
  ['KnackHound', 'https://knackhound.online/'],
  ['Taped Wall', 'https://tapedwall.firehox.com/'],
  ['GitHub', 'https://github.com/abrar225'],
  ['Strick9', 'https://www.youtube.com/channel/UCyPo6C0l5cMKLAcF9Z76QVA'],
  ...versions.map(({ version, name, current, slug }) => [
    'v' + version + ' · ' + name,
    current ? '/' : '/versions/' + slug + '/',
  ]),
  ...projects.map((p) => [p.title, '/work/' + p.slug + '/', p.image]),
].map(([title, path, image]) => ({ title, image, url: new URL(path, location.origin).href }));

const start = { title: 'New trip', url: '' };
const blank = () => ({ entries: [start], index: 0 });

// Prevent nesting another copy of Golden Gate inside the portfolio preview.
function openSetupSeparately(e) {
  const link = e.target.closest?.('a[href]');
  if (link?.origin !== location.origin || !/^\/setup\/?$/.test(link.pathname)) return;
  e.preventDefault();
  e.stopPropagation();
  window.open(link.href, '_blank', 'noopener,noreferrer');
}

export default function SafariApp() {
  const [tabs, setTabs] = useState([blank()]);
  const [active, setActive] = useState(0);
  const [marks, setMarks] = useState(favorites);
  const [history, setHistory] = useState([]);
  const [panel, setPanel] = useState(null);
  const { entries, index } = tabs[active];
  const current = entries[index];
  const marked = marks.some((item) => item.url === current.url);
  function update(tab) {
    setPanel(null);
    setTabs(tabs.map((entry, i) => (i === active ? tab : entry)));
  }
  function visit(item) {
    update({ entries: [...entries.slice(0, index + 1), item], index: index + 1 });
    setHistory((list) => [item, ...list].slice(0, 100));
    if (item.external) window.open(item.url, '_blank', 'noopener,noreferrer');
  }
  function submit(e) {
    e.preventDefault();
    const raw = e.target.elements.address.value.trim();
    if (!raw) return;
    const match = favorites.find((f) => f.title.toLowerCase() === raw.toLowerCase());
    if (match) return visit({ ...match, external: !match.url.startsWith(location.origin + '/') });
    let url;
    try {
      if (/^https?:\/\//i.test(raw) || /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(raw))
        url = new URL(/^https?:/i.test(raw) ? raw : 'https://' + raw);
    } catch {
      /* Treat malformed addresses as search terms. */
    }
    const favorite = url && favorites.find((f) => f.url === url.href);
    if (favorite) return visit({ ...favorite, external: url.origin !== location.origin });
    visit({
      url: url?.href || 'https://www.google.com/search?q=' + encodeURIComponent(raw),
      title: url?.hostname || raw,
      external: true,
    });
  }
  function close(i) {
    if (tabs.length === 1) {
      setTabs([blank()]);
      setActive(0);
    } else {
      setTabs(tabs.filter((_, j) => i !== j));
      setActive(active > i ? active - 1 : Math.min(tabs.length - 2, active));
    }
    setPanel(null);
  }
  const list = panel === 'History' ? history : marks;
  const internal = current.url.startsWith(location.origin + '/') && !current.external;
  return (
    <div className="gg-browser">
      <div className="gg-tabs">
        {tabs.map((tab, i) => (
          <div key={i} data-selected={active === i}>
            <button
              onClick={() => {
                setActive(i);
                setPanel(null);
              }}
            >
              {tab.entries[tab.index].title}
            </button>
            <button aria-label={'Close tab ' + (i + 1)} onClick={() => close(i)}>
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          aria-label="New tab"
          onClick={() => {
            setTabs([...tabs, blank()]);
            setActive(tabs.length);
            setPanel(null);
          }}
        >
          <Plus size={18} />
        </button>
      </div>
      <form className="gg-address" onSubmit={submit}>
        <button
          type="button"
          aria-label="Back"
          disabled={!index}
          onClick={() => update({ entries, index: index - 1 })}
        >
          <ArrowLeft size={16} />
        </button>
        <button
          type="button"
          aria-label="Forward"
          disabled={index === entries.length - 1}
          onClick={() => update({ entries, index: index + 1 })}
        >
          <ArrowRight size={16} />
        </button>
        <input
          key={active + ':' + index + current.url}
          name="address"
          aria-label="Search or enter address"
          defaultValue={current.url}
          onFocus={(e) => e.target.select()}
          placeholder="Search or enter address"
        />
        <button
          type="button"
          aria-label="Bookmarks"
          onClick={() => setPanel(panel === 'Bookmarks' ? null : 'Bookmarks')}
        >
          <BookOpen size={16} />
        </button>
        <button
          type="button"
          aria-label="History"
          onClick={() => setPanel(panel === 'History' ? null : 'History')}
        >
          <Clock size={16} />
        </button>
        {current.url && (
          <button
            type="button"
            aria-label={marked ? 'Remove bookmark' : 'Add bookmark'}
            onClick={() =>
              setMarks(marked ? marks.filter((m) => m.url !== current.url) : [current, ...marks])
            }
          >
            <Star fill={marked ? 'currentColor' : 'none'} size={16} />
          </button>
        )}
        {current.url && (
          <a aria-label="Open in browser" href={current.url} target="_blank" rel="noreferrer">
            <ExternalLink size={16} />
          </a>
        )}
      </form>
      {panel || !current.url ? (
        <div className="gg-pane">
          <h2>{panel || 'Where to?'}</h2>
          <p className="gg-meta">Web searches and external sites open in your browser.</p>
          <div className="gg-bookmarks">
            {list.map((item, i) => (
              <button
                key={i}
                onClick={() => visit({ ...item, external: !item.url.startsWith(location.origin + '/') })}
              >
                {item.image ? <img src={item.image} alt="" loading="lazy" /> : <b aria-hidden="true">{/^v\d/.test(item.title) ? item.title.slice(0, 2) : item.title.slice(0, 1)}</b>}
                {item.title}
              </button>
            ))}
          </div>
          {!list.length && <p>No entries yet.</p>}
        </div>
      ) : internal ? (
        <iframe
          key={current.url}
          title={current.title}
          src={current.url}
          onLoad={(e) =>
            e.currentTarget.contentDocument?.addEventListener('click', openSetupSeparately, true)
          }
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      ) : (
        <div className="gg-pane">
          <h2>{current.title}</h2>
          <a className="gg-btn" target="_blank" rel="noreferrer" href={current.url}>
            Open in browser <ExternalLink size={15} />
          </a>
        </div>
      )}
    </div>
  );
}
