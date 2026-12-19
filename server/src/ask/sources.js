// Keyword tables: which data sources a question is about, and whether it is a fetch, a question or a plan.
export const SOURCE_KEYWORDS = {
  photos: ['photo', 'photos', 'picture', 'pictures', 'image', 'images', 'gallery', 'snap', 'snaps', 'pics', 'pic'],
  music: ['song', 'songs', 'music', 'listened', 'listen', 'artist', 'artists', 'album', 'albums', 'track', 'tracks', 'heard', 'hear', 'spotify'],
  entries: ['wrote', 'write', 'journal', 'entry', 'entries', 'note', 'notes', 'diary'],
  events: ['meeting', 'meetings', 'event', 'events', 'calendar', 'appointment', 'appointments'],
  searches: ['searched', 'search', 'searches', 'google', 'googled', 'query', 'queries'],
  usage: ['app', 'apps', 'screen', 'focus', 'used', 'computer', 'usage'],
  stats: ['hours', 'stats', 'total', 'comparison', 'compare', 'vs', 'versus'],
};
export const ALL_SOURCES = Object.keys(SOURCE_KEYWORDS);

const wordsOf = (text) => String(text).toLowerCase().match(/[a-z0-9']+/g) || [];

export function detectSources(text) {
  const words = new Set(wordsOf(text));
  const found = ALL_SOURCES.filter((s) => SOURCE_KEYWORDS[s].some((k) => words.has(k)));
  if (/how much|how many/i.test(text) && !found.includes('stats')) found.push('stats');
  return { sources: found.length ? found : ALL_SOURCES, explicit: found.length > 0 };
}

const PLAN_RE = /\bplan\b|\bschedule\b|help me (?:stop|start|build|improve|get|be|sleep|exercise|focus)|make me a (?:routine|schedule)|\bgoals? for\b/i;
const QUESTION_RE = /^(?:when|why|did i|do i|am i|was i|have i)\b|\b(?:feel|felt|feeling|stress\w*|mood|happiest|saddest|proud|tired|exhausted|anxious)\b/i;
const COMPARE_RE = /\bvs\.?\b|\bversus\b|\bcompare(?:d)?\b/i;

// plan > compare > (question with no source named) > plain retrieval
export function detectMode(text, { explicitSource }) {
  if (PLAN_RE.test(text)) return 'plan';
  if (COMPARE_RE.test(text)) return 'compare';
  if (QUESTION_RE.test(text.trim()) && !explicitSource) return 'answer';
  return 'retrieve';
}

const STOP = new Set('a an the of from in on at to for and or with about me my i we you your is are was were did do does get grab give show find fetch pull bring please all everything anything any some that this these those it what which when where who how why last next past year years month months week weeks day days today yesterday ago during over between before after into q1 q2 q3 q4 spring summer autumn fall winter'.split(' '));
const MONTH_WORDS = new Set('january february march april may june july august september october november december jan feb apr jun jul aug sep sept oct nov dec'.split(' '));
const SOURCE_WORDS = new Set(Object.values(SOURCE_KEYWORDS).flat());

// What is left after removing the time phrase, source words and filler: used as a text filter ("python", "goa").
export function extractQuery(text) {
  return wordsOf(text).filter((w) => !STOP.has(w) && !MONTH_WORDS.has(w) && !SOURCE_WORDS.has(w) && !/^\d+$/.test(w) && w.length > 1).join(' ');
}
