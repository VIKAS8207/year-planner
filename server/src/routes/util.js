import multer from 'multer';
import { getSettings } from '../settings.js';
import { getProvider } from '../ai/providers.js';

export const bad = (message, status = 400) => Object.assign(new Error(message), { status });

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024, files: 2000 } });

// multer decodes names as latin1; folder uploads carry unicode paths.
export const uploadedFiles = (req) => (req.files || []).map((f) => ({ name: Buffer.from(f.originalname, 'latin1').toString('utf8'), buffer: f.buffer }));

export function yearRange(year) {
  const y = Number(year) || new Date().getFullYear();
  return { year: y, from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), prevFrom: new Date(y - 1, 0, 1) };
}

export const dateRange = (field, from, to) => (from || to ? { [field]: { ...(from && { $gte: new Date(from) }), ...(to && { $lt: new Date(to) }) } } : {});

export async function pickProvider(ctx) {
  const settings = await getSettings();
  return { settings, provider: ctx.providerFor ? ctx.providerFor(settings) : getProvider(settings) };
}

// Fail fast (before a job starts) when a cloud provider has no key.
export function assertCanGenerate({ settings, provider }) {
  if (provider.name === 'anthropic' && !settings.keys.anthropic) throw bad('No Anthropic API key. Add one in Settings, or switch to the demo/ollama provider.');
  if (provider.name === 'openai' && !settings.keys.openai) throw bad('No OpenAI API key. Add one in Settings, or switch provider.');
}
