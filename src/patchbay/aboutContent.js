import { buildContributionCalendar, getContributionStats } from '../lib/github/calendar.js';
import { writingEntries } from './writingContent.js';

export const aboutPortrait = {
  src: '/assets/v5/about/abrar-cutout.webp',
  width: 483,
  height: 1249,
  alt: 'Illustrated portrait of Abrar Akhunji',
};

export const aboutCopy = {
  intro: 'I’m an AI/ML and full-stack engineer in Ahmedabad, India. I work across model inference, system architecture, and the interfaces people use.',
  work: [
    'I build software around local model inference, computer vision, and the full-stack systems that put those capabilities in people’s hands.',
    'Lately I’ve been exploring local AI execution and developer toolchains, and writing about latent attention, KV caching, and speculative decoding.',
  ],
};

export const aboutChapters = {
  study: { title: 'Study', line: 'Information technology since 2020: first a diploma, now a degree.' },
  experience: { title: 'Work', line: 'Four internships, from web design to machine learning.' },
  builds: { title: 'Builds', line: 'Local AI, developer tools, native apps and the web.' },
  now: { title: 'Now', line: 'What I’m working on and writing about.' },
};

export const aboutDock = [['take-off', 'Sky'], ...Object.entries(aboutChapters).map(([id, { title }]) => [id, title])];

// The degree starts in August 2023. The diploma lists years only.
const studySpans = new Map([
  ['Diploma in Information Technology', [2020, 2023]],
  ['Bachelor of Engineering (IT)', [2023.6, null]],
]);

const axisStart = 2020;
const axisEnd = 2027;
export const studyAxis = Array.from({ length: axisEnd - axisStart }, (_, index) => axisStart + index);
export const studyBar = ([from, to]) => ({
  '--from': `${((from - axisStart) / (axisEnd - axisStart) * 100).toFixed(2)}%`,
  '--length': `${(((to ? to + .5 : axisEnd) - from) / (axisEnd - axisStart) * 100).toFixed(2)}%`,
});

export const aboutClouds = { far: ['bank', 'tower', 'puff'], near: ['bank', 'puff', 'tower'] };

const milestones = [
  { title: 'Diploma in Information Technology', year: 2020, label: 'Education' },
  { title: 'Bachelor of Engineering (IT)', year: 2023, label: 'Education · ongoing' },
  { title: 'Web Developer & Designer Intern', year: 2024, label: 'Internship', credential: 'Web Developer & Designer Intern' },
  { title: 'Python Django Intern', year: 2025, label: 'Internship', credential: 'Python Django Certificate' },
  { title: 'Full-Stack Python Intern', year: 2026, label: 'Internship', credential: 'Full-Stack Python Internship' },
  { title: 'AI/ML Python Intern', year: 2026, id: 'climb-2026-ai-ml', label: 'Internship', credential: 'Machine Learning with Python Including AI' },
];

const paperLabels = new Map([
  ['GUNIpreneur Bootcamp', 'Award'],
  ['Google Cybersecurity', 'Certificate'],
  ['Smart India Hackathon', 'Hackathon'],
]);
const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

const months = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/g;
const initials = /\b(ai|ml)\b/g;

// The records use capitals throughout; the page sets them in sentence case.
export const tidyCase = text => text.toLowerCase()
  .replace(months, month => month[0].toUpperCase() + month.slice(1))
  .replace(initials, word => word.toUpperCase())
  .replace(/^\w/, letter => letter.toUpperCase());

export const aboutDate = date => dayFormat.format(new Date(date));

const photos = [
  { image: '/images/myimg.jpg', title: 'Abrar Akhunji', meta: 'Photo', after: 2 },
  { image: '/assets/v5/about/abrar-portrait-small.webp', title: 'Abrar Akhunji', meta: 'Illustrated portrait', after: 8 },
];

// Every project, with the awards and photos spaced between them.
function getOrbit(projects, papers) {
  const cards = projects.map(({ slug, title, category, year, image }) => ({
    kind: 'project', key: slug, title, meta: `${tidyCase(category)} · ${year}`, image, path: `/work/${slug}/`,
  }));
  const extras = [
    ...photos.map(photo => ({ kind: 'photo', key: photo.image, ...photo })),
    ...papers.map(({ title, desc, label, driveLink }, index) => ({
      kind: 'paper', key: title, title, meta: desc, label, href: driveLink, after: 1 + index * 4,
    })),
  ].sort((a, b) => b.after - a.after);
  for (const { after, ...card } of extras) cards.splice(Math.min(after, cards.length), 0, card);
  return cards;
}

export function getAboutContent(portfolio, contributions, posts) {
  const records = new Map([
    ...portfolio.education.map(item => [item.degree, { date: item.date, detail: item.school }]),
    ...portfolio.experience.map(item => [item.role, { date: item.date, detail: item.desc }]),
  ]);
  const credentials = new Map(portfolio.certifications.map(item => [item.title, item]));
  const timeline = milestones.filter(item => records.has(item.title)).map(({ title, year, id, label, credential }) => {
    const certificate = credentials.get(credential);
    if (certificate) credentials.delete(credential);
    return { ...records.get(title), id: id ?? `climb-${year}`, title, year, label, certificate };
  });
  const papers = [...paperLabels.keys(), ...[...credentials.keys()].filter(title => !paperLabels.has(title))]
    .filter(title => credentials.has(title))
    .map(title => ({ ...credentials.get(title), label: paperLabels.get(title) ?? 'Certificate' }));
  const { totalContributions: total, firstDate, lastDate, throughDate } = getContributionStats(contributions);
  return {
    study: timeline.filter(item => studySpans.has(item.title)).map(item => ({ ...item, span: studySpans.get(item.title) })),
    internships: timeline.filter(item => item.label === 'Internship').reverse(),
    papers,
    projects: portfolio.projects,
    orbit: getOrbit(portfolio.projects, papers),
    skills: portfolio.skills,
    notes: writingEntries(posts),
    activity: {
      total, firstDate, lastDate, profileUrl: contributions.profileUrl,
      weeks: buildContributionCalendar(contributions.days, throughDate).weeks,
    },
  };
}
