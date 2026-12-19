import { Setting } from './models.js';

export const DEFAULTS = {
  provider: 'anthropic', // anthropic | openai | ollama | demo
  models: { anthropic: 'claude-sonnet-5-5', openai: 'gpt-4o', ollama: 'llama3.1', demo: 'demo' },
  ollamaHost: 'http://localhost:11434',
  redact: true,
  redactNames: [], // third-party names to scrub before anything leaves this machine
  keys: { anthropic: '', openai: '' },
};

export async function getSettings() {
  const doc = await Setting.findById('main').lean();
  const s = doc?.value || {};
  return {
    ...DEFAULTS, ...s,
    models: { ...DEFAULTS.models, ...s.models },
    keys: {
      anthropic: s.keys?.anthropic || process.env.ANTHROPIC_API_KEY || '',
      openai: s.keys?.openai || process.env.OPENAI_API_KEY || '',
    },
  };
}

// Never returns a key.
export function publicSettings(s) {
  const { keys, ...rest } = s;
  return { ...rest, hasKey: { anthropic: !!keys.anthropic, openai: !!keys.openai } };
}

export async function saveSettings(patch) {
  const cur = (await Setting.findById('main').lean())?.value || {};
  const next = { ...cur };
  for (const k of ['provider', 'ollamaHost', 'redact', 'redactNames']) if (patch[k] !== undefined) next[k] = patch[k];
  if (patch.models) next.models = { ...cur.models, ...patch.models };
  if (patch.keys) {
    next.keys = { ...cur.keys };
    for (const [p, v] of Object.entries(patch.keys)) if (typeof v === 'string' && v.trim()) next.keys[p] = v.trim();
  }
  if (patch.clearKey) next.keys = { ...next.keys, [patch.clearKey]: '' };
  await Setting.findByIdAndUpdate('main', { value: next }, { upsert: true });
  return getSettings();
}
