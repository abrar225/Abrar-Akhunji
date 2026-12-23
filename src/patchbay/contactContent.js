import { ORGANIZATION_ID, PERSON_ID } from '../lib/content/urls.js';

export const contactIntro = 'Tell me what you’re building or the kind of teammate you’re looking for. I’m open to engineering roles, projects, and collaborations.';
export const letterCopy = {
  greeting: 'Dear Abrar,',
  topic: 'I’m writing about',
  message: 'Your letter',
  name: 'Your name',
  email: 'Your email',
  signature: 'Sign it, if you like',
  send: 'Fold and send',
  hint: 'A few lines are plenty.',
  sending: 'Sending your letter…',
  sentTitle: 'It’s on its way.',
  sent: 'Your letter went straight to my inbox.',
  returned: 'Your letter didn’t go through. Please check it and try again, or email me directly.',
};
export const letterErrors = {
  name: 'Add your name so I know who’s writing.',
  email: 'Add an email address I can reply to.',
  message: 'Write at least a sentence.',
  busy: 'Too many letters came in this hour. Yours is still here. Try again later, or send it from your mail app.',
  failed: 'Your letter didn’t go through, but it’s still here. Try again, or send it from your mail app.',
};
export const letterEndpoint = '/api/contact.php';

export const contactSocial = [
  ['GitHub', 'https://github.com/abrar225'],
  ['LinkedIn', 'https://www.linkedin.com/in/abrar-akhunji/'],
  ['X', 'https://x.com/Abrarakhunji'],
  ['Hugging Face', 'https://huggingface.co/abrar225'],
];

export const contactTopics = [
  {
    slug: 'full-time-role',
    hint: 'Good to know: the role, the team, and where it’s based.',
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
    hint: 'Good to know: what you’re building, who’s involved, and when you need it.',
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
    hint: 'Good to know: what needs a second look, and what you run today.',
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
    hint: 'No agenda needed.',
    title: 'Just saying hi',
    line: 'No agenda needed',
    subject: 'Hello',
    body: `Hi Abrar,

[Say what’s on your mind.]

Thanks,
[your name]`,
  },
];

/** Opens a mail app with the topic's draft, or with the letter already written on the page. */
export function contactMailto(email, topic, letter) {
  const address = `mailto:${email}`;
  if (!topic && !letter?.message) return address;

  // Some mail apps cut off very long links.
  const written = letter?.message && `${letter.message.slice(0, 1600)}\n\n${letter.name}`.trim();
  const subject = encodeURIComponent(topic?.subject ?? 'New letter');
  const body = encodeURIComponent((written || topic.body).replace(/\r?\n/g, '\r\n'));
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
