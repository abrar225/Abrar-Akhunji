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
export const homeAboutTools = ['Python', 'Django', 'React', 'OpenCV'];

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
