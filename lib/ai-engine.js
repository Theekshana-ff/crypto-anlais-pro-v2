// Model calls. Two engines behind one function:
//   - LangChain.js (prompt template -> chat model -> output parser) when the @langchain/* packages are installed
//   - a plain fetch engine otherwise (no dependency), also used if the LangChain path has a glue problem
// AI_ENGINE=fetch forces the plain engine. Provider errors never carry the provider's raw message (it can echo the key).
const deps = require('./ai-deps');

const MAX_OUT_TOKENS = 700;
const MODEL_TIMEOUT_MS = 25000;
// Claude 5 models think before they answer, and that thinking counts as output: without extra room the answer is cut off or empty.
const THINKS = /^claude-(fable|mythos|opus|sonnet|haiku)-5/;
const THINKING_ROOM = 6000;
// The same for the free Gemini and Groq models. Groq counts the room against its small per-minute limit, so gpt-oss gets less.
const thinkRoom = (model) => (/^gemini-(2\.5|[3-9])/.test(model) ? 6000 : /gpt-oss/.test(model) ? 1500 : 0);

function providerError(status) {
  const e = new Error('AI provider error');
  e.http = 502;
  if (status === 401 || status === 403) e.message = 'The AI provider rejected the API key.';
  else if (status === 404) e.message = 'Model not found. Check the model name (AI_MODEL).';
  else if (status === 429) e.message = 'AI provider rate limit or quota reached.';
  else if (status === 503) e.message = 'The AI is busy right now. Try again in a minute.';
  else e.message = `AI provider error (HTTP ${status}).`;
  return e;
}

function timeoutError() {
  const e = new Error('AI provider did not answer in time.');
  e.http = 504;
  return e;
}

function cleanHistory(history, firstMustBeUser) {
  const out = [];
  if (!Array.isArray(history)) return out;
  for (const h of history.slice(-4)) {
    if (!h || (h.role !== 'user' && h.role !== 'assistant') || typeof h.content !== 'string') continue;
    const want = out.length === 0 ? (firstMustBeUser ? 'user' : h.role) : (out[out.length - 1].role === 'user' ? 'assistant' : 'user');
    if (h.role !== want) continue;
    out.push({ role: h.role, content: h.content.slice(0, 1200) });
  }
  if (out.length && out[out.length - 1].role === 'user') out.pop();   // the new question is always the next user turn
  return out;
}

function parseJsonLoose(text) {
  if (typeof text !== 'string') return null;
  const t = text.replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch (_) { return null; }
}

async function postJson(url, headers, body, timeoutMs = MODEL_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await deps.fetch(url, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  } catch (_) {
    throw timeoutError();
  } finally {
    clearTimeout(timer);
  }
}

// ---- plain fetch engine ----
async function fetchComplete(prov, system, userText, history, maxTokens, timeoutMs, effort) {
  if (prov.style === 'anthropic') {
    const messages = [...cleanHistory(history, true), { role: 'user', content: userText }];
    const thinks = THINKS.test(prov.model);
    const res = await postJson(`${prov.baseUrl}/messages`,
      { 'x-api-key': prov.key, 'anthropic-version': '2023-06-01' },
      { model: prov.model, max_tokens: maxTokens + (thinks ? THINKING_ROOM : 0), system, messages, ...(thinks ? { output_config: { effort: effort || 'low' } } : {}) }, timeoutMs);
    if (!res.ok) throw providerError(res.status);
    const j = await res.json();
    if (j && j.stop_reason === 'refusal') { const e = providerError(502); e.message = 'Claude declined to answer this request.'; throw e; }
    const text = (Array.isArray(j && j.content) ? j.content : []).filter(p => p && p.type === 'text').map(p => p.text).join('\n').trim();
    if (!text) throw providerError(502);
    return text;
  }
  const messages = [{ role: 'system', content: system }, ...cleanHistory(history, false), { role: 'user', content: userText }];
  const url = `${prov.baseUrl}/chat/completions`;
  const headers = { Authorization: `Bearer ${prov.key}` };
  const room = thinkRoom(prov.model), low = room ? { reasoning_effort: 'low' } : {};
  maxTokens += room;
  let res = await postJson(url, headers, { model: prov.model, messages, max_tokens: maxTokens, ...low }, timeoutMs);
  let badKey = false;
  if (res.status === 400) {
    // Newer OpenAI models want max_completion_tokens instead of max_tokens. Retry once.
    let hint = '';
    try { hint = await res.text(); } catch (_) {}
    badKey = /API[ _]key/i.test(hint);   // Gemini answers 400, not 401, for a wrong key
    if (/max_completion_tokens/.test(hint)) res = await postJson(url, headers, { model: prov.model, messages, max_completion_tokens: maxTokens, ...low }, timeoutMs);
  }
  if (!res.ok) throw providerError(badKey ? 401 : res.status);
  const j = await res.json();
  let text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (Array.isArray(text)) text = text.map(p => (p && p.text) || '').join('\n');
  text = typeof text === 'string' ? text.trim() : '';
  if (!text) throw providerError(502);
  return text;
}

// ---- LangChain engine ----
const lcCache = {};
async function lcLoad(style) {
  if (deps.lcLoad) return deps.lcLoad(style);
  if (lcCache[style] !== undefined) return lcCache[style];
  try {
    const prompts = await import('@langchain/core/prompts');
    const parsers = await import('@langchain/core/output_parsers');
    const mod = style === 'anthropic' ? await import('@langchain/anthropic') : await import('@langchain/openai');
    lcCache[style] = {
      ChatPromptTemplate: prompts.ChatPromptTemplate,
      MessagesPlaceholder: prompts.MessagesPlaceholder,
      StringOutputParser: parsers.StringOutputParser,
      JsonOutputParser: parsers.JsonOutputParser,
      Chat: style === 'anthropic' ? mod.ChatAnthropic : mod.ChatOpenAI
    };
  } catch (_) {
    lcCache[style] = null;   // not installed: the plain engine is used
  }
  return lcCache[style];
}

// Returns { text, data } on success, or null when LangChain is unavailable / had a glue problem.
async function lcComplete(prov, system, userText, history, maxTokens, wantJson, timeoutMs) {
  const lc = await lcLoad(prov.style);
  if (!lc) return null;
  try {
    const hist = cleanHistory(history, prov.style === 'anthropic').map(h => [h.role === 'user' ? 'human' : 'ai', h.content]);
    const common = { model: prov.model, apiKey: prov.key, maxTokens, maxRetries: 0 };
    const model = prov.style === 'anthropic'
      ? new lc.Chat({ ...common, anthropicApiUrl: prov.baseUrl.replace(/\/v1$/, '') })
      : new lc.Chat({ ...common, configuration: { baseURL: prov.baseUrl } });
    // The data goes in as variables, so braces inside JSON are never read as template placeholders.
    const prompt = lc.ChatPromptTemplate.fromMessages([['system', '{system}'], new lc.MessagesPlaceholder('history'), ['human', '{input}']]);
    // Text out of the chain, then our own tolerant JSON reader: a model that wraps the JSON in prose or code fences
    // is handled here once, instead of failing in the parser and triggering a second, slow call on the plain engine.
    const chain = prompt.pipe(model).pipe(new lc.StringOutputParser());
    const out = await chain.invoke({ system, history: hist, input: userText }, { signal: AbortSignal.timeout(timeoutMs) });
    const text = typeof out === 'string' ? out.trim() : '';
    if (!text) return null;
    return wantJson ? { text, data: parseJsonLoose(text) } : { text };
  } catch (e) {
    const st = e && (e.status || (e.response && e.response.status));
    if (Number.isInteger(st)) throw providerError(st);
    if (e && (e.name === 'AbortError' || e.name === 'TimeoutError' || /abort|timed? ?out/i.test(String(e.message)))) throw timeoutError();
    return null;
  }
}

async function engineStatus() {
  const mode = (process.env.AI_ENGINE || 'auto').toLowerCase() === 'fetch' ? 'fetch' : 'auto';
  const installed = mode === 'fetch' ? false : !!(await lcLoad('openai'));
  return { mode, langchain: installed, engine: installed ? 'langchain' : 'fetch' };
}

// opts: { system, user, history, json, maxTokens, timeoutMs, effort (Claude only) }  ->  { text, data?, engine }
async function complete(prov, opts) {
  const maxTokens = opts.maxTokens || MAX_OUT_TOKENS;
  const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : MODEL_TIMEOUT_MS;
  const forcePlain = (process.env.AI_ENGINE || 'auto').toLowerCase() === 'fetch';
  if (!forcePlain && prov.style !== 'anthropic' && !thinkRoom(prov.model)) {   // models that think go straight to their API, with the extra room
    const t0 = Date.now();
    const r = await lcComplete(prov, opts.system, opts.user, opts.history, maxTokens, !!opts.json, timeoutMs);
    if (r) return { ...r, engine: 'langchain' };
    // LangChain answered nothing after a long wait: a second call on the plain engine would run past the serverless time limit.
    if (Date.now() - t0 > timeoutMs * 0.6) throw timeoutError();
  }
  const text = await fetchComplete(prov, opts.system, opts.user, opts.history, maxTokens, timeoutMs, opts.effort);
  return { text, data: opts.json ? parseJsonLoose(text) : undefined, engine: 'fetch' };
}

module.exports = { complete, engineStatus, cleanHistory, parseJsonLoose, providerError, lcLoad, MAX_OUT_TOKENS };
