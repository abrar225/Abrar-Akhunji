// The first specific topic wins. Keep the mapping identical in HTML and React.
const topics = [
  ['memory', /cache|memory|offload|\bkv\b/i],
  ['receiver', /safety|security|attack|alignment|containment/i],
  ['scope', /decod|optimization|attention|prefill|quantization/i],
  ['radar', /agent|orchestrat/i],
  ['keyboard', /tool|developer|coding|software|workbench/i],
  ['tape', /infrastructure|serving|kernel|distributed|cuda|gpu/i],
];

export function coverFor(post) {
  const subject = [post.title, ...post.tags, post.techTree?.branch].join(' ');
  const kind = topics.find(([, pattern]) => pattern.test(subject))?.[0] || 'terminal';
  const seed = [...post.slug].reduce((hash, char) => (31 * hash + char.charCodeAt(0)) >>> 0, 0);
  return { src: '/assets/station/' + kind + '.webp', color: seed % 6, tilt: (seed % 13) - 6 };
}
