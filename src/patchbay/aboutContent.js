import { buildContributionCalendar, getContributionStats } from '../lib/github/calendar.js';
import { writingEntries } from './writingContent.js';

export const aboutPortrait = {
  src: '/assets/v5/about/abrar-cutout.webp',
  width: 483,
  height: 1249,
  alt: 'Illustrated portrait of Abrar Akhunji',
};

export const aboutCopy = {
  intro: 'I’m an AI/ML and full-stack engineer in Ahmedabad, India. I work across model inference, system architecture, and the production interfaces people use.',
  work: [
    'I build software around local model inference, computer vision, and the full-stack systems that put those capabilities in people’s hands.',
    'Lately I’ve been exploring local AI execution and developer toolchains, and writing about latent attention, KV caching, and speculative decoding.',
  ],
};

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
const projectSlugs = ['fixo-flow', 'packetlark', 'framecast-studio'];
const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export const aboutDate = date => dayFormat.format(new Date(date));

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
    timeline,
    papers,
    projects: projectSlugs.map(slug => portfolio.projects.find(project => project.slug === slug)).filter(Boolean),
    skills: portfolio.skills,
    notes: writingEntries(posts),
    activity: {
      total, firstDate, lastDate, profileUrl: contributions.profileUrl,
      weeks: buildContributionCalendar(contributions.days, throughDate).weeks,
    },
  };
}
