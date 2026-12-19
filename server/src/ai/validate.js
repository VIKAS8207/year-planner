// The honesty gate. A sentence ships only if every citation in it resolves to
// evidence that was actually shown to the model ([S] = the local stats block).
export const CITE_RE = /\[((?:[EV]\d+|S)(?:\s*[,;]\s*(?:[EV]\d+|S))*)\]/g;

export function extractRefs(text) {
  const refs = new Set();
  for (const m of String(text).matchAll(CITE_RE)) m[1].split(/\s*[,;]\s*/).forEach((r) => refs.add(r.trim()));
  return refs;
}

// Punctuation inside quoted journal text ("…year of health. I want to…") is not a sentence boundary.
const MASK = '\u0001';
const mask = (t) => t.replace(/(["“])([^"”]*)(["”])/g, (_m, a, body, b) => a + body.replace(/[.!?]/g, MASK) + b);

function splitSentences(line) {
  const parts = mask(line).split(/(?<=[.!?])\s+(?=\S)/).map((p) => p.replaceAll(MASK, '.'));
  const out = [];
  for (const p of parts) {
    if (out.length && /^(?:\[[^\]]*\]\.?\s*)+$/.test(p)) out[out.length - 1] += ` ${p}`; // trailing "[E1]" belongs to previous sentence
    else out.push(p);
  }
  return out;
}

export function validateMarkdown(md, allowed) {
  const ok = new Set([...allowed, 'S']);
  const invalid = [];
  const lines = [];
  for (const raw of String(md).split('\n')) {
    const m = raw.match(/^(\s*(?:[-*+]|\d+\.)\s+|\s*)(.*)$/);
    const [, prefix, rest] = m;
    if (!rest.trim() || /^#{1,6}\s/.test(rest) || /^\|/.test(rest) || /^[-=_]{3,}$/.test(rest.trim())) { lines.push(raw); continue; }
    const kept = [];
    for (const s of splitSentences(rest)) {
      const refs = [...extractRefs(s)];
      const bad = refs.filter((r) => !ok.has(r));
      if (!refs.length) invalid.push({ sentence: s, reason: 'no citation' });
      else if (bad.length) invalid.push({ sentence: s, reason: `unresolved citation ${bad.join(', ')}` });
      else kept.push(s);
    }
    if (kept.length) lines.push(prefix + kept.join(' '));
  }
  // drop section headings left with no body
  const clean = lines.join('\n').replace(/(^|\n)(#{2,6} [^\n]*)\n+(?=#{1,6} |$)/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
  return { clean, invalid, stripped: invalid.length };
}
