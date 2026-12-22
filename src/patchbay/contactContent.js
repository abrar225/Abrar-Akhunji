import { ORGANIZATION_ID, PERSON_ID } from '../lib/content/urls.js';

export const contactPlayedKey = 'patchbay-crew-played';

export const contactIntro = 'Tell me what you’re building or the kind of teammate you’re looking for. I’m open to engineering roles, projects, and collaborations.';
export const contactBrief = 'Pick one and the crew drafts your email. Open it in your mail app when it reads right. Nothing is sent from this page.';
export const contactDraftPrompt = 'Your draft will appear here.';

export const contactSocial = [
  ['GitHub', 'https://github.com/abrar225'],
  ['LinkedIn', 'https://www.linkedin.com/in/abrar-akhunji/'],
  ['X', 'https://x.com/Abrarakhunji'],
  ['Hugging Face', 'https://huggingface.co/abrar225'],
];

export const contactTopics = [
  {
    slug: 'full-time-role',
    title: 'Full-time role',
    line: 'Join an in-house AI/ML or product engineering team',
    subject: 'Full-time role enquiry',
    body: `Hi Abrar,

I’d like to talk about a full-time role.

Role and team: [role, and the team it sits in]
Location: [Ahmedabad, Gandhinagar, Bangalore or remote]
What the work involves: [one or two lines]

Thanks,
[your name]`,
  },
  {
    slug: 'project-sprint',
    title: 'Project sprint',
    line: 'A scoped 2–6 week build',
    subject: 'Project sprint enquiry',
    body: `Hi Abrar,

I’d like to talk about a project sprint.

What we’re building: [one or two lines]
Team and location: [who we are, where we work]
Timeline: [when you would need it]

Thanks,
[your name]`,
  },
  {
    slug: 'technical-advisory',
    title: 'Technical advisory',
    line: 'Architecture reviews, model evaluation and delivery support',
    subject: 'Technical advisory enquiry',
    body: `Hi Abrar,

I’d like to talk about technical advisory.

What needs a second look: [architecture, model evaluation or delivery]
Team and stack: [who we are, what we run]
Timeline: [when you would need it]

Thanks,
[your name]`,
  },
  {
    slug: 'hello',
    title: 'Just saying hi',
    line: 'No agenda needed',
    subject: 'Hello',
    body: `Hi Abrar,

[Say what’s on your mind.]

Thanks,
[your name]`,
  },
];

export function contactMailto(email, topic) {
  const address = `mailto:${email}`;
  if (!topic) return address;

  const subject = encodeURIComponent(topic.subject);
  const body = encodeURIComponent(topic.body.replace(/\r?\n/g, '\r\n'));
  return `${address}?subject=${subject}&body=${body}`;
}

export function contactSchemaWithoutTelephone(text) {
  if (!text.includes('"telephone"')) return text;

  let entity;
  try { entity = JSON.parse(text); }
  catch { return text; }
  if (entity?.['@id'] !== PERSON_ID && entity?.['@id'] !== ORGANIZATION_ID) return text;

  // Keep the shared entities on Contact while removing their direct and nested numbers.
  return JSON.stringify(entity, (key, value) => key === 'telephone' ? undefined : value, 2)
    .replaceAll('<', '\\u003c');
}
