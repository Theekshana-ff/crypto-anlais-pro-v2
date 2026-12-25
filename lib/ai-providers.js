// Provider manager (the "CC-Switch idea" inside the app): many providers and keys in one place,
// one of them active, the others used as automatic fallback. Keys come from server environment variables only.
//
//   AI_API_KEY                one key (provider detected from the key, or named by AI_PROVIDER); AI_MODEL / AI_BASE_URL apply to it
//   AI_KEY_<NAME>             one key per provider: OPENAI ANTHROPIC GEMINI DEEPSEEK GROQ OPENROUTER MOONSHOT SAMBANOVA FIREWORKS XAI MISTRAL CUSTOM
//   AI_MODEL_<NAME>           model for that provider (required for MOONSHOT SAMBANOVA FIREWORKS XAI MISTRAL CUSTOM)
//   AI_BASE_URL_<NAME>        optional base URL override (required for CUSTOM: any OpenAI-compatible API)
//   AI_PROVIDER               which provider is active first (default: the first one configured)
//   AI_FALLBACK=0             turn automatic fallback off (default on when two or more providers work)
const PRESETS = {
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { label: 'Claude (Anthropic)', base: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5' },
  gemini: { label: 'Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.6-flash' },
  deepseek: { label: 'DeepSeek', base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  groq: { label: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  openrouter: { label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' }
};
// Base URLs taken from the CC Switch presets. No default model: set AI_MODEL_<NAME>.
const EXTRA = {
  moonshot: { label: 'Moonshot (Kimi)', base: 'https://api.moonshot.cn/v1' },
  sambanova: { label: 'SambaNova', base: 'https://api.sambanova.ai/v1' },
  fireworks: { label: 'Fireworks', base: 'https://api.fireworks.ai/inference/v1' },
  xai: { label: 'xAI (Grok)', base: 'https://api.x.ai/v1' },
  mistral: { label: 'Mistral', base: 'https://api.mistral.ai/v1' },
  custom: { label: 'Custom (OpenAI-compatible)', base: '' }
};
const KEY_IDS = [...Object.keys(PRESETS), ...Object.keys(EXTRA)];

function env(name) {
  const v = process.env[name];
  return typeof v === 'string' ? v.trim() : '';
}

function detectProvider(key) {
  if (/^sk-ant-/.test(key)) return 'anthropic';
  if (/^sk-or-/.test(key)) return 'openrouter';
  if (/^(AIza|AQ\.)/.test(key)) return 'gemini';
  if (/^gsk_/.test(key)) return 'groq';
  return 'openai';
}

function validBaseUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch (_) {
    return false;
  }
}

function build(id, key, model, baseUrl) {
  const preset = PRESETS[id] || EXTRA[id] || {};
  const base = (baseUrl || preset.base || '').replace(/\/+$/, '');
  const m = model || preset.model || '';
  const label = preset.label || id;
  if (!base) return { id, label, error: `${label}: set AI_BASE_URL${id === 'custom' ? '_CUSTOM' : ''}.` };
  if (!validBaseUrl(base)) return { id, label, error: `${label}: the base URL must be an https URL.` };
  if (!m) return { id, label, error: `${label}: set AI_MODEL${id === 'custom' ? '_CUSTOM' : '_' + id.toUpperCase()}.` };
  return { id, label, provider: id, baseUrl: base, model: m, key, style: id === 'anthropic' ? 'anthropic' : 'openai' };
}

// { usable: [...], problems: [...], activeId, fallback }
function listProviders() {
  const usable = [];
  const problems = [];
  const seen = new Set();
  const add = (p) => {
    if (seen.has(p.id)) return;
    seen.add(p.id);
    (p.error ? problems : usable).push(p);
  };

  const multi = {};
  for (const id of KEY_IDS) {
    const k = env('AI_KEY_' + id.toUpperCase());
    if (k) multi[id] = k;
  }
  const want = env('AI_PROVIDER').toLowerCase();

  const single = env('AI_API_KEY');
  if (single) {
    const id = want && want !== 'auto' && !multi[want] ? want : detectProvider(single);
    add(build(id, single, env('AI_MODEL'), env('AI_BASE_URL')));
  }
  for (const id of Object.keys(multi)) {
    add(build(id, multi[id], env('AI_MODEL_' + id.toUpperCase()), env('AI_BASE_URL_' + id.toUpperCase())));
  }

  const activeId = usable.some(p => p.id === want) ? want : (usable[0] ? usable[0].id : null);
  const fallback = env('AI_FALLBACK') !== '0' && usable.length > 1;
  return { usable, problems, activeId, fallback };
}

// The order to try: the chosen provider first, then (if fallback is on) the others. At most 3.
function tryOrder(list, wantedId) {
  const first = list.usable.find(p => p.id === wantedId) || list.usable.find(p => p.id === list.activeId) || list.usable[0];
  if (!first) return [];
  if (!list.fallback) return [first];
  return [first, ...list.usable.filter(p => p.id !== first.id)].slice(0, 3);
}

module.exports = { PRESETS, EXTRA, detectProvider, listProviders, tryOrder, validBaseUrl };
