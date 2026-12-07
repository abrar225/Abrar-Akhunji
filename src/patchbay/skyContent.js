export const skyName = 'Abrar Akhunji';
export const skyBio = 'I build local AI tools, developer software, and native apps.';
export const defaultSkyProject = 'packetlark';

export const skyClouds = [
  { name: 'tower', width: 860, height: 579 },
  { name: 'bank', width: 1000, height: 333 },
  { name: 'puff', width: 600, height: 403 },
  { name: 'puff', width: 600, height: 403 },
  { name: 'tower', width: 860, height: 579 },
  { name: 'bank', width: 1000, height: 333 },
  { name: 'puff', width: 600, height: 403 },
];

export const cloudPath = name => `/assets/v5/sky/cloud-${name}.webp`;

export function orderSkyProjects(projects) {
  const opening = ['fixo-flow', 'framecast-studio', defaultSkyProject];
  return [
    ...opening.map(slug => projects.find(project => project.slug === slug)).filter(Boolean),
    ...projects.filter(project => !opening.includes(project.slug)),
  ];
}

export function skyCardPosition(distance) {
  const angle = Math.max(-2.5, Math.min(2.5, distance));
  const drop = Math.abs(angle) ** 1.45;
  return { '--sky-card-angle': angle.toFixed(3), '--sky-card-drop': drop.toFixed(3) };
}
