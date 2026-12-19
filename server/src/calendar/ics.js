import crypto from 'node:crypto';

// RFC 5545 export. Pure: events in, text out. Used for open reminders and for plan drafts.
// event: { uid, start: Date, summary, description?, minutes? }

const CRLF = '\r\n';
const MAX_OCTETS = 75;
const DEFAULT_MINUTES = 15;
const ALARM_BEFORE = '-PT10M';

// Text values: escape \ ; , and newlines, and drop control characters so user text can never inject new ICS lines.
export const escapeText = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

const utc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// Lines longer than 75 octets continue on the next line after one space (never splitting a multi-byte character).
export function fold(line) {
  const out = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch);
    const limit = out.length ? MAX_OCTETS - 1 : MAX_OCTETS;
    if (currentBytes + chBytes > limit) { out.push(current); current = ''; currentBytes = 0; }
    current += ch;
    currentBytes += chBytes;
  }
  out.push(current);
  return out.map((l, i) => (i ? ` ${l}` : l)).join(CRLF);
}

export const stableUid = (...parts) => `${crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 24)}@yearreflector.local`;

export function buildIcs(events, { now = new Date(), name = 'YearReflector' } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//YearReflector//Plans//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(name)}`];
  for (const e of events) {
    const end = new Date(e.start.getTime() + (e.minutes || DEFAULT_MINUTES) * 60_000);
    lines.push(
      'BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${utc(now)}`, `DTSTART:${utc(e.start)}`, `DTEND:${utc(end)}`,
      `SUMMARY:${escapeText(e.summary)}`, ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
      'BEGIN:VALARM', `TRIGGER:${ALARM_BEFORE}`, 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(e.summary)}`, 'END:VALARM', 'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join(CRLF) + CRLF;
}
