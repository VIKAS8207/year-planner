// One example per kind of import: the chips shown under the Ask box only offer what the user actually has.
export const EXAMPLES = [
  { kinds: ['ics', 'journal', 'markdown', 'dayone', 'zip'], text: 'What did I write last month?' },
  { kinds: ['spotify', 'zip'], text: 'Songs I heard last year' },
  { kinds: ['takeout', 'zip'], text: 'What did I search for last month?' },
  { kinds: ['ics', 'zip'], text: 'Compare this year vs last year' },
  { kinds: ['ics', 'journal', 'markdown', 'dayone', 'zip'], text: 'Plan a better week' },
  { kinds: ['ics', 'journal', 'markdown', 'dayone', 'spotify', 'takeout', 'zip'], text: 'What happened on this day?' },
];
const FALLBACK = ['Photos from last year', 'What happened on this day?', 'Plan a better week'];

export function examplesFor(importKinds) {
  if (!importKinds?.length) return FALLBACK;
  // ImportLog stores compound kinds like "ics+journal+spotify".
  const have = new Set(importKinds.flatMap((k) => String(k || '').split('+')).filter(Boolean));
  const picked = EXAMPLES.filter((e) => e.kinds.some((k) => have.has(k))).map((e) => e.text);
  return [...new Set([...picked, 'Photos from last year'])].slice(0, 5);
}
