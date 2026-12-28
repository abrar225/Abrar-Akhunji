// Browsers hand over every installed voice, including macOS joke voices and
// decades-old synthesizers. Only voices that suit a long read are offered.
const UNSUITABLE = new Set([
  // Novelty voices, under their current and older macOS names
  'albert', 'bad', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'deranged', 'good', 'hysterical', 'jester',
  'organ', 'pipe', 'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox',
  // Early synthesizers
  'agnes', 'bruce', 'fred', 'junior', 'kathy', 'princess', 'ralph', 'vicki', 'victoria', 'espeak',
  // Eloquence, the flat screen reader voices
  'eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley',
]);
// Warmest first. Used to order voices of the same quality.
const FAVOURITES = [
  'ava', 'aria', 'jenny', 'sonia', 'neerja', 'zoe', 'allison', 'serena', 'samantha', 'karen', 'moira', 'tessa',
  'libby', 'kate', 'tara', 'daniel', 'aman', 'evan', 'nathan', 'oliver', 'rishi',
];
const ACCENTS = { US: 'American', GB: 'British', IN: 'Indian', AU: 'Australian', IE: 'Irish', ZA: 'South African', CA: 'Canadian', NZ: 'New Zealand' };

function plainName(voice) {
  return voice.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s+-\s+English.*$/i, '')
    .replace(/\s*\(.*$/, '')
    .replace(/\s+Online$/i, '')
    .replace(/^Google (?:US|UK) English\s*/i, 'Google ')
    .trim();
}
const firstWord = (voice) => plainName(voice).toLowerCase().split(/[\s-]/)[0];
const region = (voice) => voice.lang.split(/[-_]/)[1]?.toUpperCase() || '';

function quality(voice) {
  if (/natural|neural|premium|siri/i.test(voice.name)) return 4;
  if (/enhanced/i.test(voice.name)) return 3;
  if (/^google/i.test(voice.name)) return 2;
  return FAVOURITES.includes(firstWord(voice)) ? 1 : 0;
}
function warmth(voice) {
  const index = FAVOURITES.indexOf(firstWord(voice));
  return index < 0 ? FAVOURITES.length : index;
}

/** The few voices worth offering, best first. Empty when the browser default is the better choice. */
export function pickNarrationVoices(available, limit = 5) {
  const seen = new Set();
  return available
    .filter((voice) => /^en(?:[-_]|$)/i.test(voice.lang) && !UNSUITABLE.has(firstWord(voice)))
    .sort((a, b) => quality(b) - quality(a) || warmth(a) - warmth(b) || Number(b.default || false) - Number(a.default || false))
    .filter((voice) => {
      const key = `${plainName(voice).toLowerCase()}|${region(voice)}`;
      return seen.has(key) ? false : seen.add(key);
    })
    .slice(0, limit);
}

export function voiceLabel(voice) {
  const name = plainName(voice), accent = ACCENTS[region(voice)];
  // Android names its voices after the language instead of a person.
  const shown = !name || /^english\b/i.test(name) ? 'Device voice' : name;
  return accent ? `${shown} · ${accent}` : shown;
}
