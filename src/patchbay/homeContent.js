import { skyName } from './skyContent.js';

const portraitPath = '/assets/v5/about/abrar-portrait';
export const homePortrait = {
  src: `${portraitPath}.webp`,
  srcSet: `${portraitPath}-small.webp 540w, ${portraitPath}.webp 900w`,
  sizes: '(max-width: 735px) min(76vw, 19rem), (max-width: 1050px) 33vw, 24rem',
  width: 900,
  height: 1600,
  alt: `Illustrated portrait of ${skyName} beside a waterfall`,
};
export const homeAbout = 'I’m drawn to the work between a model that runs and a product someone can use. That means making choices about latency, recovery paths, packaging, and the interface people actually touch.';
export const homeAboutGreeting = 'Hi, I’m';
export const homeAboutName = `${skyName}.`;
export const homeAboutRole = 'AI & full-stack engineer';
export const homeAboutLocation = 'Ahmedabad, India';
const projectNotes = {
  'fixo-flow': 'Local voice dictation for everyday apps',
  packetlark: 'A local workspace for building and testing API requests',
  'framecast-studio': 'Screen recording for portrait and landscape video',
  'get-vanished': 'Hand-gesture vanishing effects for Google Meet',
  knackhound: 'A skill router and MCP server for AI coding agents',
  'taped-wall': 'Notes, calendar, focus timer and wallpapers on your desktop',
  'fixo-cli': 'An open-source AI coding assistant for the terminal',
  gourmetgo: 'Food ordering, vendor management and delivery tracking',
  'library-management': 'Library inventory, borrowing and reader accounts',
  'real-vs-ai': 'Image forensics for detecting AI-generated pictures',
  'cattle-breed': 'Image classification for 41 Indian cattle breeds',
  'brain-tumor': 'A computer vision study of MRI scans',
  'kids-space': 'An educational Android app built with Java',
};

// Both the static homepage and the interactive desk use the same records.
export function deskRecords({ experience, education, certifications, skills, projects }, github) {
  const recognition = record => ['award', 'trophy'].includes(record.icon);
  const weeks = [];
  github.days.forEach(({ count }, day) => {
    const index = Math.floor(day / 7);
    weeks[index] = (weeks[index] || 0) + count;
  });
  const peak = Math.max(1, ...weeks);
  return [
    { id: 'experience', title: 'Experience', items: experience.map(({ role, ...rest }) => ({ title: role, ...rest })) },
    { id: 'education', title: 'Education', items: education.map(({ degree, school, date }) => ({ title: degree, desc: school, date })) },
    { id: 'certificates', title: 'Certifications', items: certifications.filter(record => !recognition(record)) },
    { id: 'achievements', title: 'Achievements', items: certifications.filter(record => recognition(record) || record.achievement) },
    { id: 'activity', title: 'GitHub activity', url: github.profileUrl,
      bars: weeks.map(count => Math.max(4, Math.round(count / peak * 100))),
      items: [{ title: github.totalContributions.toLocaleString('en') + ' contributions',
        desc: github.days[0].date + ' to ' + github.days.at(-1).date }] },
    { id: 'tools', title: 'My setup', subtitle: 'Mac mini', items: skills.map(({ t, d }) => ({
      title: t === 'Others' ? 'Development environment' : t, desc: d,
    })) },
    { id: 'projects', title: 'Projects', items: projects.map(({ title, slug, summary, year }) => ({
      title, desc: projectNotes[slug] || summary, date: year, href: '/work/' + slug + '/',
    })) },
  ];
}

const snapshotImages = [
  { slug: 'fixo-flow', src: '/assets/build-room/products/fixo-flow-settings.jpg', width: 1040, height: 768 },
  { slug: 'real-vs-ai', width: 1600, height: 873 },
  { slug: 'framecast-studio', width: 1200, height: 750 },
];

export function homeSnapshots(projects) {
  return snapshotImages.map(({ slug, src, width, height }) => {
    const { title, image } = projects.find(project => project.slug === slug);
    return { title, href: `/work/${slug}/`, src: src ?? image, width, height };
  });
}
