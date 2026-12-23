export const flightSections = [
  ['capabilities', 'Services'],
  ['process', 'Process'],
  ['engagements', 'Options'],
  ['coverage', 'Places'],
  ['questions', 'FAQ'],
];

export const flightCopy = {
  capabilities: 'Four kinds of work. The projects beside each one are there to be opened.',
  process: 'One sheet of paper, four folds: from your problem to something your team can fly.',
  engagements: 'Pick the one that fits. Your letter opens with it already chosen.',
  coverage: 'Based in Ahmedabad. I work on-site with teams across Gujarat and travel for focused delivery in Bangalore, with remote collaboration everywhere else.',
  timezone: 'IST (UTC+5:30). English, Hindi, Gujarati.',
  questions: 'Still wondering about something? Send the problem, the team and the timeline.',
};

// How far the sheet is folded at each step of an engagement.
export const processFolds = [0, .3, .56, 1];

export const serviceProof = ({ proof = [] }, projects) => proof.map(slug => projects.find(project => project.slug === slug)).filter(Boolean)
  .map(({ slug, title, image, imageAlt }) => ({ title, image, imageAlt, href: `/work/${slug}/` }));
export const privateTechNote = ({ privateTech = [] }) => privateTech.length ? `Also used in private work: ${privateTech.join(', ')}` : '';

export const enquiryHref = email => `mailto:${email}?subject=Project%20enquiry`;
export const engagementHref = title => `/contact/?topic=${encodeURIComponent(title.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''))}`;
export function flightHeadline(headline) {
  return headline.split(/(?<=full-stack) |(?<=engineering, built) /);
}
