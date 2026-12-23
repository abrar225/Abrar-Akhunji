import { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { getAllBlogs } from '../../../lib/blogUtils';
import { postPath } from '../../../lib/content/urls';
import { aboutDate } from '../../../patchbay/aboutContent';

export default function WeatherNotesApp({ args }) {
  const posts = useMemo(() => getAllBlogs(), []);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(args?.slug || posts[0]?.slug);
  const found = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? posts.filter(({ title, description, tags = [] }) => `${title} ${description} ${tags.join(' ')}`.toLowerCase().includes(words)) : posts;
  }, [posts, query]);
  const post = found.find(({ slug }) => slug === chosen) ?? found[0];

  return (
    <div className="gg-split">
      <aside className="gg-sidebar" aria-label="Articles">
        <label className="gg-search-box"><Search size={15} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${posts.length} articles`} aria-label="Search articles" /></label>
        <div className="gg-side-list">
          {found.map(({ slug, title, date }) => (
            <button key={slug} type="button" className="gg-side-item gg-note" data-active={post?.slug === slug} onClick={() => setChosen(slug)}>
              <span>{title}<small>{aboutDate(date)}</small></span>
            </button>
          ))}
        </div>
      </aside>
      <article className="gg-pane" key={post?.slug}>
        {post ? (
          <>
            {post.heroImage && <img className="gg-cover" src={post.heroImage} alt="" />}
            <h2>{post.title}</h2>
            <p className="gg-meta">{aboutDate(post.date)}, {post.readingTime} min read</p>
            <p>{post.description}</p>
            <div className="gg-actions">
              <a className="gg-btn gg-btn-primary" target="_blank" rel="noreferrer" href={postPath(post.slug)}>Read the article <ArrowUpRight size={15} aria-hidden="true" /></a>
              <a className="gg-btn" target="_blank" rel="noreferrer" href="/blog/">All articles</a>
            </div>
          </>
        ) : <p>No articles match “{query}”.</p>}
      </article>
    </div>
  );
}
