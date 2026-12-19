// Day One JSON export ({ entries: [{ creationDate, text, tags, uuid }] }).
export function parseDayOne(json, { name = 'Journal.json' } = {}) {
  const arr = Array.isArray(json?.entries) ? json.entries : null;
  if (!arr) return null; // not a Day One file
  const out = [];
  for (const e of arr) {
    const ts = new Date(e.creationDate);
    const text = String(e.text || '').replace(/\\([.!#()\-])/g, '$1').trim();
    if (!text || Number.isNaN(ts.getTime())) continue;
    const first = text.split('\n')[0].replace(/^#+\s*/, '').trim();
    out.push({
      sourceType: 'dayone', sourcePath: name, timestamp: ts,
      title: first.slice(0, 80), body: text, tags: e.tags || [],
      meta: { uuid: e.uuid, place: e.location?.placeName },
    });
  }
  return out;
}
