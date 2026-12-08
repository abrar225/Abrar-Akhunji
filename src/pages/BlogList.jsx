import { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getAllBlogs, getTopTags } from '../lib/blogUtils';
import { postPath, blogPath, BLOG_NAME, BLOG_DESCRIPTION } from '../lib/content/urls.js';
import { editionDate, groupNotesByMonth } from '../lib/content/blogEdition.js';
import SEO from '../components/SEO';
import BlogSkyHeader from '../patchbay/BlogSkyHeader';
import { skyLabels } from '../patchbay/skyWeather';
import TechTree from '../components/blog/TechTree';
import { ArrowUpRight, ChevronDown, List, GitBranch, Search, X } from 'lucide-react';

const dateLabel = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function BlogList({ sky }) {
  const allBlogs = getAllBlogs();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTag = searchParams.get('tag');
  const query = searchParams.get('q') || '';
  const [view, setView] = useState('list');
  const searchRef = useRef(null);
  const archiveRef = useRef(null);
  const beforeFilter = useRef(null);
  const running = useRef([]);

  function measureEntries() {
    for (const animation of running.current) animation.cancel();
    running.current = [];
    if (!sky.motion || !archiveRef.current) return;
    beforeFilter.current = new Map();
    for (const entry of archiveRef.current.querySelectorAll('.desk-entry')) {
      const rect = entry.getBoundingClientRect();
      if (rect.top >= innerHeight) break;
      if (rect.bottom > 0) beforeFilter.current.set(entry.dataset.note, rect);
    }
  }

  useLayoutEffect(() => {
    const previous = beforeFilter.current;
    beforeFilter.current = null;
    if (!sky.motion || !previous || !archiveRef.current) return;
    for (const entry of archiveRef.current.querySelectorAll('.desk-entry')) {
      const from = previous.get(entry.dataset.note);
      if (!from) continue;
      const to = entry.getBoundingClientRect();
      if (to.bottom < 0 || to.top > innerHeight) continue;
      const x = from.left - to.left;
      const y = from.top - to.top;
      if (Math.abs(x) + Math.abs(y) <= 1) continue;
      running.current.push(entry.animate([
        { transform: `translate(${x}px,${y}px)` },
        { transform: 'none' },
      ], { duration: 280, easing: 'cubic-bezier(.2,.75,.25,1)' }));
    }
    return () => {
      for (const animation of running.current) animation.cancel();
      running.current = [];
    };
  }, [query, activeTag, sky.motion]);

  useEffect(() => {
    const shortcut = event => {
      const editing = event.target instanceof Element && event.target.closest('input, textarea, [contenteditable=true]');
      if (event.key === '/' && !editing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault(); searchRef.current?.focus();
      } else if (event.key === 'Escape' && event.target === searchRef.current) {
        event.preventDefault();
        searchRef.current.blur();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [setSearchParams]);
  const tags = useMemo(() => getTopTags(10), []);
  const blogs = useMemo(() => {
    const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    return allBlogs.filter((blog) => {
      if (activeTag && !blog.tags.includes(activeTag)) return false;
      const text = `${blog.title} ${blog.description} ${blog.tags.join(' ')}`.toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [allBlogs, activeTag, query]);
  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    measureEntries();
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };
  const featured = !activeTag && !query.trim() ? blogs[0] : null;
  const remaining = featured ? blogs.slice(1) : blogs;
  const groups = groupNotesByMonth(remaining);
  const today = editionDate(new Date());
  const schema = [{
    '@context': 'https://schema.org', '@type': 'Blog',
    '@id': 'https://abrarakhunji.com/blog/#blog', name: BLOG_NAME,
    url: 'https://abrarakhunji.com/blog/', description: BLOG_DESCRIPTION, inLanguage: 'en-IN',
    author: { '@id': 'https://abrarakhunji.com/#person' }, publisher: { '@id': 'https://abrarakhunji.com/#person' },
    blogPost: allBlogs.map((blog) => ({
      '@type': 'BlogPosting', headline: blog.title,
      url: `https://abrarakhunji.com${postPath(blog.slug)}`,
      datePublished: blog.date, dateModified: blog.updated || blog.date, description: blog.description,
    })),
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: BLOG_NAME, item: 'https://abrarakhunji.com/blog/' },
    ],
  }];

  return (
    <main className="reading-desk">
      <SEO title={`${BLOG_NAME} — AI & Systems Engineering Blog | Abrar Akhunji`} description={BLOG_DESCRIPTION} path={blogPath()}
        keywords={['AI engineering blog', 'LLM inference', 'agent systems', 'model architecture', 'computer vision engineering']} schema={schema} />
      <BlogSkyHeader sky={sky} className="blog-masthead">
        <div className="blog-edition">
          <time dateTime={today.day} data-edition-date>{today.label}</time>
          <span>{skyLabels[sky.scene]}</span>
          <span>No. {allBlogs.length}</span>
        </div>
        <h1>{BLOG_NAME}</h1>
        <p>{BLOG_DESCRIPTION}</p>
      </BlogSkyHeader>
      <div className="blog-paper">
      <div className="patch-wide patch-desk-index">
      {view === 'list' && featured && <section className="desk-feature" aria-label="Latest article">
        <Link to={postPath(featured.slug)} className="desk-feature-sheet" data-cursor="Read">
          <div className="patch-desk-feature-copy">
            <div className="desk-feature-meta"><span>Latest note</span><time dateTime={featured.date}>{dateLabel(featured.date)}</time></div>
            <h2>{featured.title}</h2>
            <p>{featured.description}</p>
            <span className="desk-read"><span>{featured.readingTime} min read</span><ArrowUpRight size={20} aria-hidden="true" /></span>
          </div>
          {featured.heroImage && <div className="patch-desk-cover"><img src={featured.heroImage} alt="" width="1200" height="675" decoding="async" fetchPriority="high" /></div>}
        </Link>
      </section>}
      <div className="desk-tools">
        <div className="desk-search" role="search">
          <Search size={18} aria-hidden="true" />
          <input aria-label="Search articles" ref={searchRef} type="search" placeholder="Search articles…" value={query}
            onKeyDown={event => {
              if (event.key === 'Escape' && query) {
                event.stopPropagation();
                event.preventDefault();
                updateFilter('q', '');
              }
            }} onChange={event => updateFilter('q', event.target.value)} />
          <kbd className="desk-search-hint" aria-hidden="true">/</kbd>
        </div>
        <div className="desk-view" role="group" aria-label="Article view">
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={16} aria-hidden="true" /> List</button>
          <button type="button" aria-pressed={view === 'tree'} onClick={() => setView('tree')}><GitBranch size={16} aria-hidden="true" /> Tech Tree</button>
        </div>
      </div>
      <details className="desk-filter"><summary>Topics{activeTag && ` / ${activeTag}`} <ChevronDown size={15} aria-hidden="true" /></summary><div className="desk-topics" role="group" aria-label="Filter articles by topic">
        <button type="button" aria-pressed={!activeTag} onClick={() => updateFilter('tag', null)}>All posts <span>{allBlogs.length}</span></button>
        {tags.map(({ tag, count }) => <button key={tag} type="button" aria-pressed={activeTag === tag} onClick={() => updateFilter('tag', tag)}>{tag} <span>{count}</span></button>)}
        {activeTag && !tags.some(({ tag }) => tag === activeTag) && <button type="button" aria-pressed="true" onClick={() => updateFilter('tag', null)}>{activeTag} <X size={12} /></button>}
      </div>
      </details>
      <p className="desk-result" role="status">{blogs.length} {blogs.length === 1 ? 'note' : 'notes'}{activeTag ? ` on ${activeTag}` : ''}{query.trim() ? ` matching “${query.trim()}”` : ''}</p>
      {blogs.length === 0 ? <div className="desk-empty">
        <h2>No notes found.</h2><p>Try another topic or a different search.</p>
        <button type="button" onClick={() => {
          measureEntries();
          const next = new URLSearchParams(searchParams);
          next.delete('q');
          next.delete('tag');
          setSearchParams(next, { replace: true, preventScrollReset: true });
          searchRef.current?.focus({ preventScroll: true });
        }}>Show all notes</button>
      </div> : view === 'tree' ? <div className="desk-tree"><TechTree blogs={blogs} motionEnabled={sky.motion} /></div> : <div className="desk-articles" ref={archiveRef}>
        {groups.map(({ month, label, posts: notes }) => <section className="desk-month" key={month} aria-labelledby={`edition-${month}`}>
          <h2 className="desk-month-label" id={`edition-${month}`}>{label}</h2>
          <div className="desk-month-notes">
            {notes.map((blog) => <article key={blog.slug} className="desk-entry" data-note={blog.slug}>
              <div className="desk-entry-meta"><time dateTime={blog.date}>{dateLabel(blog.date)}</time><span>{blog.readingTime} min read</span></div>
              <h3><Link to={postPath(blog.slug)} data-cursor="Read">{blog.title}<ArrowUpRight className="desk-entry-arrow" size={17} aria-hidden="true" /></Link></h3>
              <p>{blog.description}</p>
              <p className="desk-entry-topics">{blog.tags.slice(0, 2).join(' / ')}</p>
            </article>)}
          </div>
        </section>)}
      </div>}
      </div>
      </div>
    </main>
  );
}
