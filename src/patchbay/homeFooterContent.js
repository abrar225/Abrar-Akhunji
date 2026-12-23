import { siteDirectory, versionLinks } from './chromeContent.js';
import { cloudPath, skyName } from './skyContent.js';

export const footerTitle = 'Let’s make something useful.';
export const footerAvailability = 'Open to engineering roles & collaborations';
export const footerName = skyName;
export const footerNameParts = skyName.split(' ');

export function footerGroups(resume, versions) {
  return [
    {
      heading: 'Explore',
      links: siteDirectory.filter(([, url]) => url !== '/contact/').map(([label, url]) =>
        url === '/hire/' ? ['Engineering services', url] : [label, url]),
    },
    {
      heading: 'Elsewhere',
      links: [['GitHub', 'https://github.com/abrar225'], ['LinkedIn', 'https://www.linkedin.com/in/abrar-akhunji/'], ['Résumé', resume]],
    },
    {
      heading: 'Versions',
      links: versionLinks(versions).filter(({ current }) => !current).map(({ label, url }) => [label, url]),
    },
    {
      heading: 'Legal',
      links: [['Privacy', '/privacy/'], ['Terms', '/terms/']],
    },
  ];
}

export const footerScene = {
  meadow: { src: '/assets/v5/footer/meadow.webp', width: 1920, height: 342 },
  smallMeadow: '/assets/v5/footer/meadow-small.webp',
  rider: { src: '/assets/v5/footer/rider.webp', width: 360, height: 305 },
  clouds: [
    { src: cloudPath('bank'), width: 1000, height: 333 },
    { src: cloudPath('puff'), width: 600, height: 403 },
  ],
};
