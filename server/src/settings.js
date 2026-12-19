import { Setting } from './models.js';
import { ALLOWED_PROVIDERS } from './config.js';
import { httpError } from './lib/errors.js';
import { isSafeModelName, isSafeOllamaHost } from './security.js';

export const DEFAULTS = {
  provider: 'anthropic', // anthropic | openai | ollama | demo
  models: { anthropic: 'claude-sonnet-5-5', openai: 'gpt-4o', ollama: 'llama3.1', demo: 'demo' },
  geminiModel: 'gemini-2.0-flash', // vision model for face tagging
  ollamaHost: 'http://localhost:11434',
  redact: true,
  redactNames: [], // third-party names to scrub before anything leaves this machine
  includeExactSearches: false, // off: LLM narratives see topic counts, never raw queries
  samplerEnabled: false, // screen-time sampler (macOS only)
  usageCategories: {}, // app name (lowercase) -> category, overrides the built-in map
  keys: { anthropic: '', openai: '', gemini: '' },
};

const SCALARS = ['provider', 'ollamaHost', 'redact', 'redactNames', 'geminiModel', 'includeExactSearches', 'samplerEnabled', 'usageCategories'];

export async function getSettings() {
  const doc = await Setting.findById('main').lean();
  const s = doc?.value || {};
  return {
    ...DEFAULTS, ...s,
    models: { ...DEFAULTS.models, ...s.models },
    keys: {
      anthropic: s.keys?.anthropic || process.env.ANTHROPIC_API_KEY || '',
      openai: s.keys?.openai || process.env.OPENAI_API_KEY || '',
      gemini: s.keys?.gemini || process.env.GEMINI_API_KEY || '',
    },
  };
}

// Never returns a key.
export function publicSettings(s) {
  const { keys, ...rest } = s;
  return { ...rest, hasKey: Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, !!v])) };
}

export async function saveSettings(patch) {
  if (patch.provider !== undefined && !ALLOWED_PROVIDERS.includes(patch.provider)) throw httpError('Unknown provider.');
  if (patch.ollamaHost !== undefined && !isSafeOllamaHost(patch.ollamaHost)) throw httpError('Ollama host must be an http(s) loopback URL (or set ALLOW_REMOTE_OLLAMA=1).');
  if (patch.geminiModel !== undefined && !isSafeModelName(patch.geminiModel)) throw httpError('Invalid Gemini model name.');
  const cur = (await Setting.findById('main').lean())?.value || {};
  const next = { ...cur };
  for (const k of SCALARS) if (patch[k] !== undefined) next[k] = patch[k];
  if (patch.models) next.models = { ...cur.models, ...patch.models };
  if (patch.keys) {
    next.keys = { ...cur.keys };
    for (const [p, v] of Object.entries(patch.keys)) if (typeof v === 'string' && v.trim()) next.keys[p] = v.trim();
  }
  if (patch.clearKey) next.keys = { ...next.keys, [patch.clearKey]: '' };
  await Setting.findByIdAndUpdate('main', { value: next }, { upsert: true });
  return getSettings();
}
