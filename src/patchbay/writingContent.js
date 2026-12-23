import { postPath } from '../lib/content/urls.js';

export const writingTitle = 'Inference Weather.';
export const writingIntro = 'Field reports on model architecture, inference, and the systems that put AI to work.';

const displayDate = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

// These stay beside the newest post because they cover software Abrar built.
const pinnedPosts = [
  'fixo-flow-local-whisper-mlx-desktop-voice-dictation-architecture',
  'packetlark-local-first-api-workbench-quickjs-openapi-mcp',
];

function homepagePosts(posts) {
  const pinned = pinnedPosts.map(slug => posts.find(post => post.slug === slug)).filter(Boolean);
  return [...new Set([posts[0], ...pinned, ...posts])].filter(Boolean).slice(0, 3);
}

export function writingEntries(posts) {
  return homepagePosts(posts).map(({ slug, title, date, readingTime, heroImage }) => ({
    title,
    date,
    dateLabel: displayDate.format(new Date(date)),
    readingTime,
    href: postPath(slug),
    heroImage,
  }));
}
