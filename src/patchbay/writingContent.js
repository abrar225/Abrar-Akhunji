import { postPath } from '../lib/content/urls.js';

export const writingTitle = 'The Neural Log.';
export const writingIntro = 'Field notes on model architecture, inference, and the systems that put AI to work.';

const displayDate = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function writingEntries(posts) {
  return posts.slice(0, 3).map(({ slug, title, date, readingTime, heroImage }) => ({
    title,
    date,
    dateLabel: displayDate.format(new Date(date)),
    readingTime,
    href: postPath(slug),
    heroImage,
  }));
}
