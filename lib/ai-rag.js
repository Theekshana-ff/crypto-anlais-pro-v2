// News retrieval for the AI (RAG without embeddings, so it works with every provider, including Claude):
//   live news -> top article pages read by Crawl4AI as Markdown -> split into chunks (LangChain splitter when installed)
//   -> the chunks most relevant to the question are ranked by keywords (BM25-style) -> only those go to the model.
// Crawl4AI pages are cached for 15 minutes so repeated clicks do not burn your free credits.
const deps = require('./ai-deps');

const NEWS_TTL_MS = 3 * 60 * 1000;
const PAGE_TTL_MS = 15 * 60 * 1000;
const FAIL_TTL_MS = 2 * 60 * 1000;
const CRAWL_TIMEOUT_MS = 15000;
const PAGE_CHARS = 6000;
const CHUNK = 700;
const OVERLAP = 80;

const newsCache = { at: 0, value: null };
const pageCache = new Map();

function env(name) {
  const v = process.env[name];
  return typeof v === 'string' ? v.trim() : '';
}

function stripText(s, n) {
  return String(s || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
}

async function newsCached(now = Date.now()) {
  if (newsCache.value && now - newsCache.at < NEWS_TTL_MS) return newsCache.value;
  const v = await deps.getNews();
  if (v && Array.isArray(v.news) && v.news.length) { newsCache.value = v; newsCache.at = now; }
  return v;
}

async function crawlCached(url, now = Date.now()) {
  const key = env('CRAWL4AI_KEY');
  if (!key || !/^https?:\/\//i.test(String(url || ''))) return '';
  const hit = pageCache.get(url);
  if (hit && now - hit.at < (hit.text ? PAGE_TTL_MS : FAIL_TTL_MS)) return hit.text;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CRAWL_TIMEOUT_MS);
  let text = '';
  try {
    const res = await deps.fetch('https://api.crawl4ai.com/scrape', {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    if (res.ok) {
      const j = await res.json();
      let md = j && j.markdown;
      if (md && typeof md === 'object') md = md.fit_markdown || md.raw_markdown || '';
      text = typeof md === 'string' ? stripText(md, PAGE_CHARS) : '';
    }
  } catch (_) {
    text = '';
  } finally {
    clearTimeout(timer);
  }
  pageCache.set(url, { at: now, text });
  if (pageCache.size > 200) for (const [k, v] of pageCache.entries()) if (now - v.at > PAGE_TTL_MS) pageCache.delete(k);
  return text;
}

function simpleSplit(text, size = CHUNK, overlap = OVERLAP) {
  const out = [];
  for (let i = 0; i < text.length; i += size - overlap) {
    out.push(text.slice(i, i + size));
    if (i + size >= text.length) break;
  }
  return out;
}

async function splitText(text) {
  try {
    const Splitter = deps.lcSplitter ? await deps.lcSplitter() : (await import('@langchain/textsplitters')).RecursiveCharacterTextSplitter;
    if (Splitter) return await new Splitter({ chunkSize: CHUNK, chunkOverlap: OVERLAP }).splitText(text);
  } catch (_) { /* package not installed: own splitter */ }
  return simpleSplit(text);
}

function tokens(s) {
  return String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3);
}

// BM25-style keyword ranking. docs: [{ text, ... }] -> best k docs, best first.
function rank(docs, query, k) {
  const q = [...new Set(tokens(query))];
  if (!q.length || !docs.length) return docs.slice(0, k);
  const toks = docs.map(d => tokens(d.text));
  const avg = toks.reduce((a, t) => a + t.length, 0) / docs.length || 1;
  const df = {};
  for (const t of toks) for (const w of new Set(t)) df[w] = (df[w] || 0) + 1;
  const scored = docs.map((d, i) => {
    const t = toks[i];
    const tf = {};
    for (const w of t) tf[w] = (tf[w] || 0) + 1;
    let score = 0;
    for (const w of q) {
      if (!tf[w]) continue;
      const idf = Math.log(1 + (docs.length - df[w] + 0.5) / (df[w] + 0.5));
      score += idf * (tf[w] * 2.2) / (tf[w] + 1.2 * (0.25 + 0.75 * t.length / avg));
    }
    return { d, score, i };
  });
  scored.sort((a, b) => (b.score - a.score) || (a.i - b.i));
  return scored.slice(0, k).map(x => x.d);
}

// -> { scraped, sources, excerpts: [{ n, label, text }], headlines: [string] }
async function newsContext({ pair, query, maxChunks = 6, crawlPages = 3 }) {
  const base = pair.replace(/USDT$/, '');
  const live = await newsCached();
  const all = Array.isArray(live && live.news) ? live.news.filter(n => n && n.title) : [];
  if (!all.length) { const e = new Error('Live crypto news unavailable right now.'); e.http = 502; throw e; }
  const re = new RegExp(`\\b${base.replace(/[^A-Z0-9]/gi, '')}\\b`, 'i');
  const rel = all.filter(n => n.categories === base || re.test(n.title));
  const items = [...rel, ...all.filter(n => !rel.includes(n))].slice(0, 10);
  const pages = await Promise.all(items.map((n, i) => i < crawlPages ? crawlCached(n.url) : Promise.resolve('')));
  const scraped = pages.filter(Boolean).length;

  const docs = [];
  for (let i = 0; i < items.length; i++) {
    const n = items[i];
    docs.push({ i, text: `${stripText(n.title, 160)}. ${stripText(n.body, 220)}` });
    if (pages[i]) for (const c of await splitText(pages[i])) docs.push({ i, text: stripText(c, CHUNK + 40) });
  }
  const best = rank(docs, query || `${base} price market outlook`, maxChunks);
  const used = new Set();
  const excerpts = best.map(d => {
    const n = items[d.i];
    used.add(d.i);
    return { n: d.i + 1, label: `[${d.i + 1}] ${stripText(n.source, 40)}: ${stripText(n.title, 120)}`, text: d.text };
  });
  return {
    scraped,
    sources: [...used].sort((a, b) => a - b).slice(0, 5).map(i => ({ title: stripText(items[i].title, 120), source: stripText(items[i].source, 40), url: items[i].url })),
    excerpts,
    headlines: items.map((n, i) => `[${i + 1}] ${stripText(n.title, 140)} (${stripText(n.source, 30)})`)
  };
}

module.exports = { newsContext, rank, simpleSplit, splitText, crawlCached, tokens, stripText, _reset: () => { newsCache.at = 0; newsCache.value = null; pageCache.clear(); } };
