export const brandIcon = '/favicon.svg?v=sky';
export const RESUME = 'https://drive.google.com/file/d/1dV5ukxF-i-9JcWCaxsbQljNwL7Dni8Jc/view?usp=sharing';
export const EMAIL = 'abrar@abrarakhunji.com';

export const primaryLinks = [['Work', '/work/'], ['About', '/about/'], ['Contact', '/contact/']];

export const versionLinks = versions => versions.toReversed().map(({ version, slug, name, current }) => ({
  label: `v${version} · ${name}`, url: current ? '/' : `/versions/${slug}/`, current: Boolean(current),
}));

export const siteDirectory = [
  ['Work', '/work/'], ['Writing', '/blog/'], ['About', '/about/'],
  ['Hire', '/hire/'], ['Contact', '/contact/'],
];
