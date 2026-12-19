import multer from 'multer';
import { getSettings } from '../settings.js';
import { getProvider } from '../ai/providers.js';
import { UPLOAD_LIMITS } from '../config.js';
import { httpError } from '../lib/errors.js';
import { isObjectId } from '../lib/strings.js';

export const bad = httpError;
export { isObjectId };

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: UPLOAD_LIMITS.maxFileBytes, files: UPLOAD_LIMITS.maxFiles } });

// multer decodes names as latin1; folder uploads carry unicode paths.
export const uploadedFiles = (req) => (req.files || []).map((f) => ({ name: Buffer.from(f.originalname, 'latin1').toString('utf8'), buffer: f.buffer }));

export function yearRange(year) {
  const y = Number(year) || new Date().getFullYear();
  return { year: y, from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), prevFrom: new Date(y - 1, 0, 1) };
}

export function dateRange(field, from, to) {
  if (!from && !to) return {};
  const cond = {};
  if (from) {
    const d = new Date(from);
    if (Number.isNaN(+d)) throw bad('Invalid "from" date.');
    cond.$gte = d;
  }
  if (to) {
    const d = new Date(to);
    if (Number.isNaN(+d)) throw bad('Invalid "to" date.');
    cond.$lt = d;
  }
  return { [field]: cond };
}

export async function pickProvider(ctx) {
  const settings = await getSettings();
  return { settings, provider: ctx.providerFor ? ctx.providerFor(settings) : getProvider(settings) };
}

// Fail fast (before a job starts) when a cloud provider has no key.
export function assertCanGenerate({ settings, provider }) {
  if (provider.name === 'anthropic' && !settings.keys.anthropic) throw bad('No Anthropic API key. Add one in Settings, or switch to the demo/ollama provider.');
  if (provider.name === 'openai' && !settings.keys.openai) throw bad('No OpenAI API key. Add one in Settings, or switch provider.');
}

// A custom ?from=&to= window (used by Ask deep links), else the calendar year in ?year=. prevFrom is the same-length window before.
export function periodRange(query) {
  const from = query.from ? new Date(query.from) : null;
  const to = query.to ? new Date(query.to) : null;
  if (!from || !to || Number.isNaN(+from) || Number.isNaN(+to) || to <= from) return yearRange(query.year);
  return { year: from.getFullYear(), from, to, prevFrom: new Date(from.getTime() - (to - from)) };
}

// A downloadable calendar file.
export const icsResponse = (res, body, filename) => res.type('text/calendar; charset=utf-8').set('Content-Disposition', `attachment; filename="${filename}"`).send(body);
