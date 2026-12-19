// Scrubs personal identifiers from text before it leaves this machine.
// Honest limit: emails/phones/URLs are pattern-based; person names only for the
// names you list in Settings (there is no reliable local NER here).
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\bhttps?:\/\/[^\s)>\]]+/gi;
const PHONE = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}\b|\b\d{10}\b/g;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function makeRedactor({ enabled = true, names = [] } = {}) {
  const counts = { emails: 0, phones: 0, urls: 0, names: 0 };
  const alias = new Map();
  const list = names.map((n) => n.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  const nameRe = list.length ? new RegExp(`\\b(${list.map(esc).join('|')})\\b`, 'gi') : null;
  const redact = (text) => {
    if (!enabled || !text) return text || '';
    let t = String(text);
    t = t.replace(EMAIL, () => { counts.emails++; return '[EMAIL]'; });
    t = t.replace(URL_RE, () => { counts.urls++; return '[URL]'; });
    t = t.replace(PHONE, () => { counts.phones++; return '[PHONE]'; });
    if (nameRe) t = t.replace(nameRe, (m) => {
      counts.names++;
      const k = m.toLowerCase();
      if (!alias.has(k)) alias.set(k, `[PERSON-${alias.size + 1}]`);
      return alias.get(k);
    });
    return t;
  };
  return { redact, counts, enabled };
}
