import { useParams, Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  getBlogBySlug,
  loadBlog,
  markPostAsRead,
  getAllBlogs,
  getRelatedBlogs,
} from '../lib/blogUtils';
import { markdownToHtml } from '../lib/content/markdown.js';
import { postPath, postUrl, absoluteUrl, PERSON_ID, WEBSITE_ID, BLOG_NAME } from '../lib/content/urls.js';
import SEO from '../components/SEO';
import NotFound from './NotFound';
import ModeToggle from '../components/blog/ModeToggle';
import WebSpeechPlayer from '../components/blog/WebSpeechPlayer';
import InteractiveBlock from '../components/blog/InteractiveBlock';
import ReadingProgress from '../components/blog/ReadingProgress';
import MessageScroller from '../components/blog/MessageScroller';
import CodeCopyButtons from '../components/blog/CodeCopyButtons';
import { BlogPostActions } from '../components/blog/BlogPostActions';
import { extractSourcesFromMarkdown } from '../components/agents/Citations';
import { ReportFigure } from '../components/station/ArticleTools';
import Newsletter from '../components/station/Newsletter';
import { ArrowLeft, ArrowUpRight, Share2, Check, Bookmark, Moon, Sun, Headphones } from 'lucide-react';

function readBookmarks() {
  try {
    const value = JSON.parse(localStorage.getItem('bookmarkedPosts') || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function safeMarkdown(source) {
  try {
    return markdownToHtml(source);
  } catch (error) {
    console.error('[blog] markdown render failed', error);
    return '<p class="text-muted">This section could not be rendered.</p>';
  }
}

function PostSkeleton() {
  return (
    <div className="max-w-[800px] mx-auto px-6 md:px-12 pt-24 pb-16" aria-busy="true" aria-label="Loading article">
      <div className="h-3 w-24 rounded bg-elevated animate-pulse mb-6" />
      <div className="h-10 w-full rounded bg-elevated animate-pulse mb-3" />
      <div className="h-10 w-4/5 rounded bg-elevated animate-pulse mb-8" />
      <div className="h-3 w-64 rounded bg-elevated animate-pulse mb-10" />
      <div className="aspect-video w-full rounded-2xl bg-elevated animate-pulse mb-10" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-4 rounded bg-elevated animate-pulse mb-3" style={{ width: `${92 - i * 7}%` }} />
      ))}
    </div>
  );
}

function LoadError({ error, onRetry }) {
  return (
    <div className="max-w-[800px] mx-auto px-6 md:px-12 pt-28 pb-20 text-center">
      <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-accent mb-4">Reader error</p>
      <h2 className="font-display text-4xl text-fg mb-4">This post could not be opened.</h2>
      <p className="text-muted text-sm max-w-md mx-auto mb-8">
        {error?.message || 'Something interrupted the request. Your connection may have dropped.'}
      </p>
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="px-5 py-3 rounded-full bg-accent text-on-accent text-sm font-medium"
        >
          Try again
        </button>
        <Link to="/blog" className="px-5 py-3 rounded-full border border-line text-sm text-fg hover:border-accent transition-colors">
          All notes
        </Link>
      </div>
    </div>
  );
}

export default function BlogPost({ sky, onRouteReady, initialPost }) {
  const { slug } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const archive = /^\/blog\/(?:\?|$)/.test(state?.archive) ? state.archive : null;
  const meta = getBlogBySlug(slug);
  const preloaded = initialPost?.slug === slug ? initialPost : null;
  const [post, setPost] = useState(preloaded);
  const [loadError, setLoadError] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'dev' ? 'dev' : 'eli5';
  const setMode = next => {
    const params = new URLSearchParams(searchParams);
    if (next === 'dev') params.set('mode', 'dev'); else params.delete('mode');
    setSearchParams(params, { replace: true, preventScrollReset: true, state });
  };
  const [bookmarked, setBookmarked] = useState(() => readBookmarks().includes(meta?.slug));
  const [shareState, setShareState] = useState('idle');
  const [theme,setTheme] = useState(()=>{
    try { return localStorage.getItem('iw-paper'); } catch { return null; }
  });
  const night = theme ? theme === 'night' : ['moonlight','rainy-night'].includes(sky.scene);
  function switchPaper() {
    const next = night ? 'day' : 'night';
    setTheme(next);
    try { localStorage.setItem('iw-paper',next); } catch { /* current visit only */ }
  }
  const contentRef = useRef(null);
  const shareTimer = useRef(null);

  // Load only this post's markdown.
  useEffect(() => {
    if (!meta || preloaded) return undefined;
    let cancelled = false;
    setPost(null);
    setLoadError(null);

    loadBlog(meta)
      .then((loaded) => {
        if (!cancelled) setPost(loaded);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error);
      });

    return () => { cancelled = true; };
  }, [meta, preloaded]);

  useLayoutEffect(() => {
    if (!meta || loadError) onRouteReady?.(true);
    else if (post?.slug === slug) onRouteReady?.(false);
  }, [loadError, meta, onRouteReady, post, slug]);

  useEffect(() => {
    if (!meta) return;
    setBookmarked(readBookmarks().includes(meta.slug));
  }, [meta]);

  useEffect(() => () => {
    if (shareTimer.current) clearTimeout(shareTimer.current);
  }, []);

  useEffect(() => {
    if (post) markPostAsRead(post.slug);
  }, [post]);

  const hasDualMode = Boolean(meta?.hasDualMode);

  const renderedContent = useMemo(() => {
    if (!post) return [];
    const sectionHtml = text => safeMarkdown(text.replace(/^\s*\*Written by Abrar Akhunji\*\s*\n/i, ''));
    return post.sections.map((section, i) => {
      if (section.type === 'neutral' || section.type === mode) {
        return { type: 'html', html: sectionHtml(section.content), key: `neutral-${i}` };
      }
      if (section.type === 'interactive') {
        return { type: 'interactive', widgetType: section.widgetType, config: section.config, key: `interactive-${i}` };
      }
      return null;
    }).filter(Boolean);
  }, [post, mode]);

  useEffect(()=>{
    if (!post || !sky.motion || !contentRef.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries=>{
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('iw-printed');
        observer.unobserve(entry.target);
      }
    });
    const nodes = contentRef.current.querySelectorAll('h2, .reader-interactive, .markdown-body img');
    nodes.forEach(node=>observer.observe(node));
    return ()=>{
      observer.disconnect();
      nodes.forEach(node=>node.classList.remove('iw-printed'));
    };
  },[post,mode,sky.motion]);

  const sources = useMemo(
    () => (post ? extractSourcesFromMarkdown(post.content) : []),
    [post]
  );

  const related = useMemo(() => getRelatedBlogs(meta, 3), [meta]);

  // Typeset math after the current mode's HTML is in the DOM.
  useEffect(() => {
    let cancelled = false;
    const root = contentRef.current;
    if (!root || !post || !root.querySelector('.math-slot')) return undefined;

    Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([{ default: katex }]) => {
      if (cancelled) return;
      root.querySelectorAll('.math-slot').forEach((el) => {
        if (el.dataset.rendered) return;
        const tex = el.dataset.tex || '';
        try {
          katex.render(tex, el, {
            displayMode: el.dataset.display === '1',
            throwOnError: false,
            strict: false,
          });
        } catch {
          el.textContent = tex;
        }
        el.dataset.rendered = '1';
      });
    });

    return () => { cancelled = true; };
  }, [post, mode, renderedContent]);

  if (!meta) return <NotFound />;
  if (meta.slug !== slug) return <Navigate to={postPath(meta.slug)} replace />;

  const allBlogs = getAllBlogs();
  const currentIndex = allBlogs.findIndex((item) => item.slug === meta.slug);
  const prevPost = currentIndex < allBlogs.length - 1 ? allBlogs[currentIndex + 1] : null;
  const nextPost = currentIndex > 0 ? allBlogs[currentIndex - 1] : null;
  const canonicalUrl = postUrl(meta.slug);

  const schemas = [{
    '@context': 'https://schema.org',
    '@type': ['TechArticle', 'BlogPosting'],
    '@id': `${canonicalUrl}#article`,
    headline: post?.title || meta.title,
    description: meta.description,
    image: meta.heroImage ? absoluteUrl(meta.heroImage) : undefined,
    inLanguage: 'en-IN',
    url: canonicalUrl,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
    datePublished: meta.date,
    dateModified: post?.updated || meta.updated || meta.date,
    timeRequired: `PT${meta.readingTime}M`,
    wordCount: post ? post.content.split(/\s+/).filter(Boolean).length : undefined,
    keywords: meta.tags.join(', '),
    articleSection: meta.techTree?.branch || 'Artificial Intelligence',
    isAccessibleForFree: true,
    author: { '@id': PERSON_ID },
    publisher: { '@id': PERSON_ID },
    isPartOf: { '@id': WEBSITE_ID },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', 'article p'],
    },
  }, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://abrarakhunji.com/' },
      { '@type': 'ListItem', position: 2, name: BLOG_NAME, item: 'https://abrarakhunji.com/blog/' },
      { '@type': 'ListItem', position: 3, name: meta.title, item: canonicalUrl },
    ],
  }];

  if (post?.faq?.length) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: post.faq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    });
  }

  const handleShare = async () => {
    if (!post) return;
    const url = canonicalUrl;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text: post.description, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareState('copied');
      if (shareTimer.current) clearTimeout(shareTimer.current);
      shareTimer.current = setTimeout(() => setShareState('idle'), 1800);
    } catch (error) {
      if (error?.name !== 'AbortError') setShareState('error');
    }
  };

  const toggleBookmark = () => {
    if (!post) return;
    try {
      const bookmarks = readBookmarks();
      const next = bookmarked
        ? bookmarks.filter((value) => value !== post.slug)
        : [...new Set([...bookmarks, post.slug])];
      localStorage.setItem('bookmarkedPosts', JSON.stringify(next));
      setBookmarked(!bookmarked);
    } catch {
      setShareState('error');
    }
  };

  return (
    <>
      <SEO
        title={post?.searchTitle || meta.title}
        description={post?.searchDescription || meta.description}
        path={postPath(meta.slug)}
        type="article"
        image={meta.heroImage}
        imageAlt={meta.title}
        publishedTime={meta.date}
        modifiedTime={post?.updated || meta.updated}
        keywords={meta.tags}
        schema={schemas}
      />
      <main className="patch-article" data-paper={theme || undefined}>
      <ReadingProgress contentRef={contentRef} refreshKey={`${meta.slug}:${mode}:${Boolean(post)}`} />
      <article className="editorial-reader">
        <header className="iw-wrap iw-article-head">
        <div className="iw-front-sky" aria-hidden="true">
          <img src="/assets/v5/sky/cloud-bank.webp" alt=""/>
          <img src="/assets/v5/sky/cloud-puff.webp" alt=""/>
        </div>
        <div className="reader-toolbar">
          <Link to={archive || '/blog/'} className="reader-back" data-reader-back={archive ? "" : undefined} onClick={event=>{
            if (event.defaultPrevented || !archive || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button!==0) return;
            event.preventDefault();
            navigate(-1);
          }}><ArrowLeft size={16} aria-hidden="true" /> <span>{BLOG_NAME}</span></Link>
          <div className="reader-toolbar-actions">
            <a href="#newsletter" className="iw-subscribe">Subscribe</a>
            <button type="button" className="reader-icon-button" onClick={switchPaper} aria-label={night?'Use light paper':'Use dark paper'}>
              {night?<Sun size={17}/>:<Moon size={17}/>}
            </button>
            <button type="button" onClick={toggleBookmark} aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this article'} aria-pressed={bookmarked} className="reader-icon-button">
              <Bookmark size={17} fill={bookmarked ? 'currentColor' : 'none'} />
            </button>
            <button type="button" onClick={handleShare} aria-label="Share this article" className="reader-icon-button">
              {shareState === 'copied' ? <Check size={17} /> : <Share2 size={17} />}
            </button>
          </div>
        </div>
        <span className="sr-only" aria-live="polite">{shareState === 'copied' ? 'Link copied to clipboard' : shareState === 'error' ? 'Could not copy the link' : ''}</span>
        <div className="iw-heading">
          <div>
            <div className="iw-meta"><time dateTime={meta.date}>{new Date(meta.date+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</time> / {mode === 'dev' ? meta.devReadingTime : meta.readingTime} min read</div>
            <h1>{meta.title}</h1>
            <div className="iw-credit">By {meta.author}
              <details><summary>Abstract &amp; topics</summary><p>{meta.description}</p>
                <div className="reader-tags">{meta.tags.map(tag=><Link key={tag} to={'/blog/?tag='+encodeURIComponent(tag)}>{tag}</Link>)}</div>
              </details>
            </div>
          </div>
          {meta.heroImage && <ReportFigure post={meta} key={meta.slug}/>}
        </div>
        </header>
        <div className="blog-paper">
        {!post && !loadError && <PostSkeleton />}
        {loadError && <LoadError error={loadError} onRetry={() => window.location.reload()} />}
        {post && <>
          <div className="reader-layout">
            <div className="reader-column">
              <div className="reader-controls">
                {hasDualMode && <ModeToggle mode={mode} onToggle={setMode}/>}
                <details className="iw-listen">
                  <summary><Headphones size={18}/> Listen</summary>
                  <WebSpeechPlayer key={post.slug+mode} contentRef={contentRef} motionEnabled={sky.motion} />
                </details>
              </div>
              <div ref={contentRef} className="reader-content">
                {renderedContent.map((section) => section.type === 'html'
                  ? <div key={section.key} className="markdown-body" dangerouslySetInnerHTML={{ __html: section.html }} />
                  : <div key={section.key} className="reader-interactive"><InteractiveBlock widgetType={section.widgetType} config={section.config} motionEnabled={sky.motion} /></div>)}
              </div>
              <CodeCopyButtons contentRef={contentRef} refreshKey={`${post.slug}:${mode}`} />
              <BlogPostActions key={post.slug} copyText={post.content} sources={sources} slug={post.slug} motionEnabled={sky.motion} />
            </div>
            <MessageScroller key={post.slug} contentRef={contentRef} mode={mode} motionEnabled={sky.motion} />
          </div>
          <Newsletter/>
          <footer className="reader-ending">
            {related.length > 0 && <section className="reader-related"><h2>Related notes</h2><div>{related.map((item) => <Link key={item.slug} to={postPath(item.slug)} data-cursor="Read"><span>{item.date} / {item.readingTime} min</span><h3>{item.title}</h3><ArrowUpRight size={18} aria-hidden="true" /></Link>)}</div></section>}
            {(prevPost || nextPost) && <nav className="reader-next" aria-label="Continue reading">
              {prevPost && <Link to={postPath(prevPost.slug)} data-cursor="Read"><span>Previous note</span><h3>{prevPost.title}</h3></Link>}
              {nextPost && <Link to={postPath(nextPost.slug)} data-cursor="Read"><span>Next note</span><h3>{nextPost.title}</h3></Link>}
            </nav>}
          </footer>
        </>}
        </div>
      </article>
      </main>
    </>
  );
}
