const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function editionDate(date) {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { day, label: dayFormat.format(date) };
}

export function groupNotesByMonth(posts) {
  const months = new Map();
  for (const post of posts) {
    const month = post.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { month, label: monthFormat.format(new Date(`${month}-01T00:00:00Z`)), posts: [] });
    months.get(month).posts.push(post);
  }
  return [...months.values()];
}
