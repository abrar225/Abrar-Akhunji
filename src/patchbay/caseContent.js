// Older project records carry generated filler. Show their real architecture
// and features instead of repeating text that says nothing.
const fillerDetail = 'Part of the project architecture.';
const fillerDecisions = new Set(['Connect the parts', 'Keep the workflow focused']);

const tidy = text => text.trim().replace(/\.+$/, '');

export function caseContent(project) {
  const detailed = project.layers.every(({ detail }) => detail !== fillerDetail);
  const steps = detailed
    ? project.layers
    : project.architecture.split('->').map(title => ({ title: tidy(title), detail: '' }));
  const decisions = project.decisions.filter(({ title }) => !fillerDecisions.has(title));
  return { steps, decisions, features: decisions.length ? [] : project.features ?? [] };
}

export const caseChapters = ({ decisions }) => [
  ['problem', 'Problem'],
  ['architecture', 'How it works'],
  ['decisions', decisions.length ? 'Decisions' : 'Features'],
  ['delivery', 'Proof'],
];

const sentenceCase = text => text.toLowerCase().replace(/^./, letter => letter.toUpperCase()).replace(/\b(ai|ml)\b/gi, word => word.toUpperCase());

export const caseFacts = ({ category, status, year }) => [['Type', sentenceCase(category)], ['Status', sentenceCase(status)], ['Year', year]];

export const demoLabel = ({ slug }) => slug === 'packetlark' ? 'Product website' : 'View project';
