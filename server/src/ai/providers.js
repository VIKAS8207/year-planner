// Pluggable LLM engine. complete(messages, {json}) -> string.
import { AI_LIMITS } from '../config.js';
import { httpError } from '../lib/errors.js';
import { isSafeOllamaHost } from '../security.js';

const fail = (message, status = 502) => httpError(message, status);

async function post(url, headers, body, label) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(AI_LIMITS.requestTimeoutMs),
    });
  } catch (e) {
    throw fail(`Could not reach ${label} (${e.cause?.code || e.message}).`);
  }
  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 300);
    try { const j = JSON.parse(text); detail = j.error?.message || j.error || detail; } catch { /* keep raw */ }
    throw fail(`${label} returned ${res.status}: ${detail}`, res.status === 401 ? 400 : 502);
  }
  return JSON.parse(text);
}

export class AnthropicProvider {
  constructor({ apiKey, model }) { this.name = 'anthropic'; this.apiKey = apiKey; this.model = model; }
  async complete(messages) {
    if (!this.apiKey) throw fail('No Anthropic API key. Add one in Settings (or set ANTHROPIC_API_KEY).', 400);
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const j = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': this.apiKey, 'anthropic-version': '2023-06-01' },
      { model: this.model, max_tokens: 4096, system, messages: messages.filter((m) => m.role !== 'system') }, 'Anthropic');
    return (j.content || []).map((b) => b.text || '').join('');
  }
}

export class OpenAIProvider {
  constructor({ apiKey, model }) { this.name = 'openai'; this.apiKey = apiKey; this.model = model; }
  async complete(messages, { json = false } = {}) {
    if (!this.apiKey) throw fail('No OpenAI API key. Add one in Settings (or set OPENAI_API_KEY).', 400);
    const j = await post('https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${this.apiKey}` },
      { model: this.model, messages, ...(json ? { response_format: { type: 'json_object' } } : {}) }, 'OpenAI');
    return j.choices?.[0]?.message?.content || '';
  }
}

export class OllamaProvider {
  constructor({ host, model }) {
    if (!isSafeOllamaHost(host)) throw fail('Ollama host must be an http(s) loopback URL (or set ALLOW_REMOTE_OLLAMA=1).', 400);
    this.name = 'ollama';
    this.host = host.replace(/\/$/, '');
    this.model = model;
  }
  async complete(messages) {
    const j = await post(`${this.host}/api/chat`, {}, { model: this.model, messages, stream: false }, `Ollama at ${this.host} (is it running, and is "${this.model}" pulled?)`);
    return j.message?.content || '';
  }
}

// Deterministic offline provider: used by tests and the "demo" setting.
// It only ever cites ids it can see in the prompt, unless hallucinate:true.
export class FakeProvider {
  constructor({ hallucinate = false, responses = null } = {}) { this.name = 'demo'; this.model = 'demo'; this.hallucinate = hallucinate; this.responses = responses; this.calls = []; }
  async complete(messages) {
    this.calls.push(messages);
    if (this.responses) return typeof this.responses === 'function' ? this.responses(messages) : this.responses.shift();
    const user = messages.filter((m) => m.role === 'user').pop().content;
    const lines = user.split('\n');
    const E = lines.filter((l) => /^\[E\d+\]/.test(l)), V = lines.filter((l) => /^\[V\d+\]/.test(l));
    const digestBullets = lines.filter((l) => /^- .*\[[EV]\d+\]/.test(l));
    const fmt = (l) => {
      const m = l.match(/^\[([EV]\d+)\]\s+(\S+)\s+(.*)$/);
      if (!m) return null;
      const txt = m[3].replace(/\s+/g, ' ').trim();
      if (m[1][0] === 'V') return `On ${m[2]}: ${txt.slice(0, 110).replace(/[.!?]+$/, '')} [${m[1]}].`;
      return `On ${m[2]} you wrote "${txt.replace(/^"[^"]*":\s*/, '').slice(0, 110).replace(/"/g, "'")}" [${m[1]}].`;
    };
    if (/^QUESTION:/m.test(user)) {
      const pts = [...E, ...V].slice(0, 4).map(fmt).filter(Boolean);
      return pts.length ? `Based on your records:\n\n${pts.map((p) => `- ${p}`).join('\n')}` : 'I could not find anything in your data about that.';
    }
    const hall = this.hallucinate ? '\n- You also climbed a mountain in July [E99999].' : '';
    if (digestBullets.length) {
      return `## Highlights\n${digestBullets.slice(0, 10).join('\n')}\n\n## Patterns\n- The imported data shows ${digestBullets.length} cited moments across the period [S].\n\n## Contradictions\n- None found in the evidence. [S]${hall}`;
    }
    return `## Highlights\n${E.slice(0, 6).map(fmt).filter(Boolean).map((p) => `- ${p}`).join('\n')}\n\n## Patterns\n${V.slice(0, 3).map(fmt).filter(Boolean).map((p) => `- ${p}`).join('\n')}\n- The stats block lists the totals for this period [S].\n\n## Contradictions\n- None found in the evidence. [S]${hall}`;
  }
}

export function getProvider(settings) {
  const p = settings.provider;
  const model = settings.models[p];
  if (p === 'anthropic') return new AnthropicProvider({ apiKey: settings.keys.anthropic, model });
  if (p === 'openai') return new OpenAIProvider({ apiKey: settings.keys.openai, model });
  if (p === 'ollama') return new OllamaProvider({ host: settings.ollamaHost, model });
  if (p === 'demo') return new FakeProvider();
  throw fail(`Unknown provider "${p}"`, 400);
}
