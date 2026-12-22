import { Marked } from 'marked';
import { BLOG_NAME, SITE_URL, postUrl } from '../src/lib/content/urls.js';

const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

function absolute(href) {
  try {
    const url = new URL(href,SITE_URL);
    return ['https:','http:'].includes(url.protocol) ? escape(url.href) : '';
  } catch { return ''; }
}

// No scripts, client-side math, relative URLs or embedded widgets in inboxes.
const email = new Marked({renderer:{
  html({text}) { return escape(text); },
  link({href,tokens}) {
    const content = this.parser.parseInline(tokens);
    const target = absolute(href);
    return target ? '<a href="'+target+'">'+content+'</a>' : content;
  },
  image({href,text}) {
    const target = absolute(href);
    return target ? '<img style="max-width:100%;height:auto" alt="'+escape(text)+'" src="'+target+'">' : escape(text);
  },
  code({text}) { return '<pre style="white-space:pre-wrap;word-break:break-word">'+escape(text)+'</pre>'; }
}});

function article(post,renderWidget) {
  const href = postUrl(post.slug);
  const parts = post.sections.map(section=>{
    if (section.type === 'interactive') {
      const fallback = renderWidget(section);
      return fallback + '<p><a href="'+href+'">Explore the interactive example</a></p>';
    }
    const heading = {eli5:'Plain language',dev:'Developer'}[section.type];
    return (heading ? '<h2>'+heading+'</h2>' : '') + email.parse(section.content)
      .replaceAll('<table>', '<table style="width:100%;border-collapse:collapse;font-size:14px" border="1" cellpadding="5">');
  });
  return '<p><a href="'+href+'">Read online</a> · <a href="'+href+'?mode=dev">Open developer version</a></p>'
    + (post.heroImage ? '<img src="'+absolute(post.heroImage)+'" alt="Article diagram" style="width:100%;height:auto">' : '')
    + parts.join('\n');
}

export function newsletterFeed(posts,renderWidget,now = Date.now()) {
  const entries = posts.map(post=>{
    const published = Date.parse(post.publishedAt || post.date+'T00:00:00+05:30');
    if (!Number.isFinite(published)) throw new Error('Invalid publishedAt for '+post.slug);
    return {post,published};
  }).filter(item=>item.published<=now).sort((a,b)=>b.published-a.published).slice(0,25);
  const items = entries.map(({post,published})=>{
    const href = escape(postUrl(post.slug));
    const content = article(post,renderWidget).replaceAll(']]>',']]]]><![CDATA[>');
    return '<item><title>'+escape(post.title)+'</title><link>'+href+'</link><guid isPermaLink="true">'+href
      +'</guid><pubDate>'+new Date(published).toUTCString()+'</pubDate><description>'+escape(post.description)
      +'</description><content:encoded><![CDATA['+content+']]></content:encoded></item>';
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>'
    +'<title>'+BLOG_NAME+'</title><link>'+SITE_URL+'/blog/</link><description>Full daily articles by Abrar Akhunji</description>'
    +items.join('\n')+'</channel></rss>';
}
