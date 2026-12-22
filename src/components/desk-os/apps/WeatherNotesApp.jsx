import { useMemo, useState } from 'react';
import { ArrowUpRight, Radio, Search } from 'lucide-react';
import { getAllBlogs } from '../../../lib/blogUtils';
import { postPath } from '../../../lib/content/urls';

export default function WeatherNotesApp({ args }) {
  const posts = useMemo(() => getAllBlogs(), []);
  const [query, setQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState(args?.slug || posts[0]?.slug);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((post) =>
      `${post.title} ${post.description} ${(post.tags || []).join(' ')}`.toLowerCase().includes(q),
    );
  }, [posts, query]);

  const active = filtered.find((post) => post.slug === selectedSlug) || filtered[0];

  return (
    <div className="gg-split">
      <aside className="gg-sidebar" aria-label="Inference Weather archive">
        <label className="gg-search-box">
          <Search size={13} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter notes…"
            aria-label="Filter Inference Weather notes"
          />
        </label>
        <p className="gg-side-label">{posts.length} field reports</p>
        <div className="gg-side-list">
          {filtered.map((post) => (
            <button
              key={post.slug}
              type="button"
              className="gg-side-item"
              data-active={active?.slug === post.slug}
              onClick={() => setSelectedSlug(post.slug)}
            >
              <span className="gg-side-badge" data-tint="cyan">
                <Radio size={12} />
              </span>
              <span className="gg-truncate">{post.title}</span>
            </button>
          ))}
        </div>
      </aside>

      <div className="gg-pane">
        {active ? (
          <>
            <p className="gg-meta">
              {active.date} · {active.readingTime} min read
            </p>
            <h2 className="gg-article-title">{active.title}</h2>
            {active.heroImage && (
              <img className="gg-article-hero" src={active.heroImage} alt={active.title} />
            )}
            <p className="gg-body-text">{active.description}</p>
            <div className="gg-tags">
              {(active.tags || []).slice(0, 6).map((tag) => (
                <span key={tag} className="gg-tag">
                  {tag}
                </span>
              ))}
            </div>
            <div className="gg-actions">
              <a
                className="gg-btn gg-btn-primary"
                target="_blank"
                rel="noreferrer"
                href={postPath(active.slug)}
              >
                Read full report <ArrowUpRight size={14} />
              </a>
              <a className="gg-btn" target="_blank" rel="noreferrer" href="/blog/">
                All reports
              </a>
            </div>
          </>
        ) : (
          <p className="gg-body-text">No notes match that search.</p>
        )}
      </div>
    </div>
  );
}
