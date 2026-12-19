// AI Analyst page (v2.47.0): AI-written trade plan (Entry / SL / TP), explain, news summary, Q&A with news (RAG),
// and a provider switcher. The browser only talks to /api/ai on this site; keys live on the server.
import { escapeHtml } from './coins.js';
import { PLAN_PRESETS, fmtPrice, planText, planAgeMin, orderLabel } from './aiplan.js';

const LS_LANG = 'ca_ai_lang';
const LS_CODE = 'ca_ai_code';
const LS_PROVIDER = 'ca_ai_provider';
const LS_PRESET = 'ca_ai_preset';

function lsGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
function lsSet(key, value) { try { localStorage.setItem(key, value); } catch (_) {} }

function emptyBox() { return { loading: false, text: '', error: '', meta: '' }; }

export function createAIState() {
  const preset = lsGet(LS_PRESET);
  return {
    status: null,
    statusLoading: false,
    lang: lsGet(LS_LANG) === 'en' ? 'en' : 'si',
    code: lsGet(LS_CODE) || '',
    provider: lsGet(LS_PROVIDER) || '',
    preset: Object.prototype.hasOwnProperty.call(PLAN_PRESETS, preset) ? preset : 'Day',
    useNews: false,
    test: { loading: false, msg: '', ok: true },
    plan: { loading: false, error: '', data: null, meta: '' },
    explain: emptyBox(),
    news: { ...emptyBox(), sources: [] },
    chat: [],
    asking: false
  };
}

// Keep numbers / short strings / small arrays only, so the AI gets a compact, safe snapshot.
export function slim(v, depth = 0) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null;
  if (typeof v === 'string') return v.slice(0, 160);
  if (typeof v === 'boolean') return v;
  if (Array.isArray(v)) {
    if (depth >= 3) return undefined;
    return v.slice(0, 8).map((x) => slim(x, depth + 1)).filter((x) => x !== undefined);
  }
  if (typeof v === 'object') {
    if (depth >= 4) return undefined;
    const out = {};
    let n = 0;
    for (const k of Object.keys(v)) {
      if (n >= 24) break;
      if (k === 'disclaimer' || k === 'engineType') continue;
      const r = slim(v[k], depth + 1);
      if (r !== undefined) { out[k] = r; n++; }
    }
    return out;
  }
  return undefined;
}

export function buildAIContext({ pair, tf, price, isLive, confluence, intelligence }) {
  return {
    pair, tf,
    price: Number.isFinite(price) ? price : null,
    dataIsLive: !!isLive,
    confluence: slim(confluence),
    intelligence: slim(intelligence)
  };
}

function textHtml(text) {
  return escapeHtml(text).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}

function metaLine(out) {
  const parts = [out.provider, out.model, out.engine === 'langchain' ? 'LangChain' : 'fetch'];
  if (out.scraped) parts.push(`${out.scraped} article page(s) read`);
  if (out.failedOver && out.failedOver.length) parts.push(`fallback after ${out.failedOver.join(', ')} failed`);
  return parts.filter(Boolean).join(' · ');
}

function statusHtml(ai) {
  const s = ai.status;
  if (ai.statusLoading && !s) return '<span class="badge badge-gray">checking…</span>';
  if (!s) return '<span class="badge badge-gray">AI status unknown</span>';
  if (!s.configured) {
    return '<span class="badge badge-amber">No AI key</span>' +
      `<div class="ai-help">${escapeHtml(s.problem || 'Set AI_API_KEY (or AI_KEY_OPENAI, AI_KEY_DEEPSEEK …) in the server environment (Vercel: Settings → Environment Variables), then redeploy.')}</div>`;
  }
  const chosen = s.providers.find((p) => p.id === ai.provider) || s.providers.find((p) => p.id === s.active) || s.providers[0];
  const opts = s.providers.map((p) => `<option value="${escapeHtml(p.id)}"${p.id === chosen.id ? ' selected' : ''}>${escapeHtml(p.label)} · ${escapeHtml(p.model)}</option>`).join('');
  const chips = `<span class="badge badge-${s.engine === 'langchain' ? 'green' : 'gray'}">${s.engine === 'langchain' ? 'LangChain' : 'plain fetch'}</span>` +
    (s.crawl4ai ? ' <span class="badge badge-blue">Crawl4AI on</span>' : '') +
    (s.fallback ? ' <span class="badge badge-blue">auto fallback</span>' : '');
  const test = ai.test.msg ? `<div class="${ai.test.ok ? 'ai-meta' : 'ai-error'}">${escapeHtml(ai.test.msg)}</div>` : '';
  return `<div class="ai-prov"><select id="ai-provider" aria-label="AI provider">${opts}</select>` +
    `<button type="button" class="tz-toggle-btn" data-ai-act="test"${ai.test.loading ? ' disabled' : ''}>${ai.test.loading ? '…' : 'Test'}</button></div>` +
    `<div class="ai-chips">${chips}</div>${test}` +
    (s.problem ? `<div class="ai-help">${escapeHtml(s.problem)}</div>` : '') +
    (s.engine !== 'langchain' && !s.langchainInstalled ? '<div class="ai-help">LangChain is optional: run <code>npm run setup:langchain</code> once to switch it on.</div>' : '');
}

function outHtml(box, emptyText) {
  if (box.loading) return '<div class="ai-loading"><div class="spinner"></div><span>AI is thinking…</span></div>';
  if (box.error) return `<div class="ai-error">${escapeHtml(box.error)}</div>`;
  if (!box.text) return `<div class="ai-empty">${escapeHtml(emptyText)}</div>`;
  return `<div class="ai-out">${textHtml(box.text)}</div>${box.meta ? `<div class="ai-meta">${escapeHtml(box.meta)}</div>` : ''}`;
}

function newsHtml(ai) {
  const n = ai.news;
  let html = outHtml(n, 'Latest headlines (and article pages, when Crawl4AI is on) are summarized for you.');
  if (n.text && n.sources && n.sources.length) {
    html += '<div class="ai-sources">' + n.sources.map((s) => {
      const u = /^https?:\/\//i.test(String(s.url || '')) ? s.url : '';
      const label = `${escapeHtml(s.source || '')}: ${escapeHtml(s.title || '')}`;
      return u ? `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${label}</a>` : `<span>${label}</span>`;
    }).join('') + '</div>';
  }
  return html;
}

function chatHtml(ai) {
  if (!ai.chat.length && !ai.asking) return '';
  const rows = ai.chat.slice(-8).map((m) => `<div class="ai-bubble ai-${m.role === 'user' ? 'user' : 'bot'}">${m.role === 'user' ? escapeHtml(m.content) : textHtml(m.content)}</div>`);
  if (ai.asking) rows.push('<div class="ai-bubble ai-bot"><div class="ai-loading"><div class="spinner"></div><span>AI is thinking…</span></div></div>');
  return rows.join('');
}

function levelRow(k, v, c) { return `<div class="ai-lv"><span>${k}</span><b${c ? ` class="${c}"` : ''}>${escapeHtml(v)}</b></div>`; }

const GROUP_LABEL = { levels: 'Key levels', liquidity: 'Liquidity', orderflow: 'Order flow', derivatives: 'Futures data', news: 'News', structure: 'Structure' };
const STANCE_ICON = { bull: '🟢', bear: '🔴', neutral: '⚪' };

function flowLine(tf, f) {
  if (!f) return '';
  return `<div><b>${escapeHtml(tf)}</b> delta ${f.deltaPct5 > 0 ? '+' : ''}${escapeHtml(String(f.deltaPct5))}% (5 candles) · CVD ${escapeHtml(f.cvdTrend)}` +
    (f.divergence && f.divergence !== 'none' ? ` · ⚠ ${escapeHtml(f.divergence)}` : '') + (f.rvol != null ? ` · vol x${escapeHtml(String(f.rvol))}` : '') + '</div>';
}

function dataHtml(r) {
  const m = r.market || {};
  const rows = [];
  rows.push(`<div><b>Price</b> ${escapeHtml(fmtPrice(m.price))} · ${escapeHtml(m.session || '')}${m.killzone ? ' · ' + escapeHtml(m.killzone) : ''}</div>`);
  const tr = m.trend || {};
  for (const tf of Object.keys(tr)) if (tr[tf]) rows.push(`<div><b>${escapeHtml(tf)}</b> ${escapeHtml(tr[tf].structure)} · EMA ${escapeHtml(tr[tf].emaStack)} · RSI ${escapeHtml(String(tr[tf].rsi))}</div>`);
  const fl = m.flow || {};
  for (const tf of Object.keys(fl)) rows.push(flowLine(tf, fl[tf]));
  const d = m.derivatives;
  if (d) {
    const bits = [];
    if (d.fundingPct != null) bits.push(`funding ${d.fundingPct}%`);
    if (d.oiRead4h) bits.push(`${d.oiRead4h} (4h)`);
    if (d.accountsLongShortRatio != null) bits.push(`L/S ${d.accountsLongShortRatio}`);
    if (bits.length) rows.push(`<div><b>Futures</b> ${bits.map((x) => escapeHtml(x)).join(' · ')}</div>`);
  } else rows.push('<div><b>Futures</b> data not reachable</div>');
  const ob = m.orderBook;
  if (ob && ob.imbalance1pct != null) rows.push(`<div><b>Order book</b> imbalance ${ob.imbalance1pct > 0 ? '+' : ''}${escapeHtml(String(ob.imbalance1pct))}% within 1%</div>`);
  rows.push(`<div><b>News</b> ${r.news && r.news.used ? 'used' : 'not available'}${r.news && r.news.scraped ? ` · ${escapeHtml(String(r.news.scraped))} page(s) read` : ''}</div>`);
  return `<details class="ai-data"><summary>Data the AI used</summary><div class="ai-engines">${rows.join('')}</div></details>`;
}

function planHtml(ai) {
  const box = ai.plan;
  const presetSel = `<select id="ai-preset" aria-label="Plan style">${Object.keys(PLAN_PRESETS).map((k) => `<option value="${k}"${k === ai.preset ? ' selected' : ''}>${k} · ${PLAN_PRESETS[k].join('/')}</option>`).join('')}</select>`;
  const controls = `<div class="ai-plan-ctl">${presetSel}<button type="button" class="tz-toggle-btn" data-ai-act="plan-calc"${box.loading ? ' disabled' : ''}>${box.data ? 'Recalculate' : 'Calculate'}</button></div>`;
  if (box.loading) return `${controls}<div class="ai-loading"><div class="spinner"></div><span>AI is reading candles, key levels, liquidity, order flow and news… (up to 40 s)</span></div>`;
  if (box.error) return `${controls}<div class="ai-error">${escapeHtml(box.error)}</div>`;
  const r = box.data;
  if (!r || !r.plan) return `${controls}<div class="ai-empty">The AI builds Entry, Stop loss and Take profit itself from live market data: key levels, liquidity, order flow, futures data, order book and news. Every plan is checked by strict rules before you see it.</div>`;

  const p = r.plan;
  const cls = p.action === 'LONG' ? 'badge-green' : p.action === 'SHORT' ? 'badge-red' : 'badge-amber';
  const head = `<div class="ai-plan-head"><span class="badge ${cls}">${escapeHtml(p.action)}</span>` +
    (p.grade && p.grade !== '-' ? ` <span class="badge badge-gray">Grade ${escapeHtml(p.grade)}</span> <span class="badge badge-gray">confidence: ${escapeHtml(p.confidence)}</span>` : '') + '</div>';
  let table = '';
  if (p.action !== 'WAIT' && p.entry != null) {
    table = `<div class="ai-levels">${levelRow('Direction', (p.direction === 'long' ? 'Long ↑' : 'Short ↓') + (p.orderType ? ' · ' + orderLabel(p.orderType) : ''))}` +
      levelRow('Entry', fmtPrice(p.entry)) + levelRow('Stop loss', fmtPrice(p.sl), 'ai-sl') + levelRow('TP1', fmtPrice(p.tp1), 'ai-tp') +
      (p.tp2 != null ? levelRow('TP2', fmtPrice(p.tp2), 'ai-tp') : '') + (p.tp3 != null ? levelRow('TP3', fmtPrice(p.tp3), 'ai-tp') : '') +
      (typeof p.netRR === 'number' ? levelRow('R:R after fees', `1:${p.netRR.toFixed(1)}`) : '') +
      (typeof p.riskAtr === 'number' ? levelRow('Stop distance', `${p.riskAtr.toFixed(1)} ATR · ${p.riskPct.toFixed(2)}%`) : '') + '</div>';
  } else {
    table = '<div class="ai-help">No valid Entry / SL / TP right now. Do not place an order.</div>' +
      (p.watch ? `<p class="ai-why"><b>Wait for:</b> ${escapeHtml(p.watch)}</p>` : '');
  }
  const rejected = p.rejected && p.rejected.length
    ? `<div class="ai-error">The AI proposed a plan but it failed the safety checks, so it is shown as WAIT:<ul class="ai-list">${p.rejected.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul></div>` : '';
  const factors = p.factors && p.factors.length
    ? `<ul class="ai-list">${p.factors.map((f) => `<li>${STANCE_ICON[f.stance] || '⚪'} <b>${escapeHtml(GROUP_LABEL[f.group] || f.group)}</b>: ${escapeHtml(f.note)}</li>`).join('')}</ul>` : '';
  const basis = p.basis && p.basis.length ? `<div class="ai-meta">Built on: ${p.basis.map((b) => `${escapeHtml(b.kind)} ${escapeHtml(fmtPrice(b.price))}`).join(' · ')}</div>` : '';
  const warn = p.warnings && p.warnings.length ? `<div class="ai-help">⚠ ${p.warnings.map(escapeHtml).join('<br>⚠ ')}</div>` : '';
  const risks = p.risks && p.risks.length ? `<ul class="ai-list">${p.risks.map((x) => `<li>⚠ ${escapeHtml(x)}</li>`).join('')}</ul>` : '';
  const age = planAgeMin(r);
  const meta = `<div class="ai-meta">Calculated ${escapeHtml(new Date(r.at).toLocaleTimeString())}${age >= 15 ? ` (${age} min ago: recalculate)` : ''} · ${escapeHtml(metaLine(r))}${r.repaired ? ' · corrected after a safety check' : ''}. AI-generated, not financial advice, no guarantee.</div>`;
  const acts = '<div class="ai-plan-ctl"><button type="button" class="tz-toggle-btn" data-ai-act="plan-copy">Copy plan</button></div>';
  return `${controls}${head}${p.summary ? `<p class="ai-why">${escapeHtml(p.summary)}</p>` : ''}${table}${rejected}` +
    (p.invalidation ? `<p class="ai-why"><b>Cancels the plan:</b> ${escapeHtml(p.invalidation)}</p>` : '') +
    `${factors}${risks}${basis}${warn}${dataHtml(r)}${meta}${acts}`;
}

export function renderAIPage({ coin, tf, ai }) {
  const needsCode = ai.status && ai.status.needsCode;
  return `
    <div id="ai-root" class="ai-root">
      <section class="card">
        <div class="card-title-row">
          <div class="card-title">✨ AI Analyst · ${escapeHtml(coin && coin.base ? coin.base : '')} ${escapeHtml(tf)}</div>
          <div class="ai-lang">
            <button type="button" class="tz-toggle-btn ${ai.lang === 'si' ? 'ai-lang-on' : ''}" data-ai-act="lang-si">සිං</button>
            <button type="button" class="tz-toggle-btn ${ai.lang === 'en' ? 'ai-lang-on' : ''}" data-ai-act="lang-en">EN</button>
          </div>
        </div>
        <div id="ai-status">${statusHtml(ai)}</div>
        ${needsCode ? `<div class="ai-code"><input type="password" id="ai-code" placeholder="Access code" autocomplete="off" value="${escapeHtml(ai.code)}"><button type="button" class="tz-toggle-btn" data-ai-act="save-code">Save</button></div>` : ''}
        <div class="ai-note">AI explains the data on this site. It is not trading advice and it can be wrong.</div>
      </section>

      <section class="card">
        <div class="card-title">🎯 AI Trade plan · Entry / SL / TP</div>
        <div id="ai-plan">${planHtml(ai)}</div>
      </section>

      <section class="card">
        <div class="card-title-row">
          <div class="card-title">🧠 Explain the current analysis</div>
          <button type="button" class="tz-toggle-btn" data-ai-act="explain">Explain</button>
        </div>
        <div id="ai-explain">${outHtml(ai.explain, 'Uses the confluence score and market intelligence of the coin and timeframe you picked.')}</div>
      </section>

      <section class="card">
        <div class="card-title-row">
          <div class="card-title">📰 News summary</div>
          <button type="button" class="tz-toggle-btn" data-ai-act="news">Summarize</button>
        </div>
        <div id="ai-news">${newsHtml(ai)}</div>
      </section>

      <section class="card">
        <div class="card-title">💬 Ask about the market</div>
        <div id="ai-chat" class="ai-chat">${chatHtml(ai)}</div>
        <label class="ai-check"><input type="checkbox" id="ai-rag"${ai.useNews ? ' checked' : ''}> Use the latest news in the answer</label>
        <div class="ai-ask">
          <input type="text" id="ai-q" maxlength="500" placeholder="e.g. Why is the trend weak on this timeframe?" autocomplete="off">
          <button type="button" class="tz-toggle-btn" data-ai-act="ask">Send</button>
        </div>
      </section>
    </div>`;
}

async function callAI(ai, payload) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (ai.code) headers['x-ai-code'] = ai.code;
    const res = await fetch('/api/ai', { method: 'POST', headers, body: JSON.stringify({ ...payload, lang: ai.lang, provider: ai.provider || undefined }) });
    let j = null;
    try { j = await res.json(); } catch (_) {}
    if (j && j.ok) return j;
    return { ok: false, error: (j && j.error) || `Request failed (HTTP ${res.status}).` };
  } catch (_) {
    return { ok: false, error: 'Could not reach the server. Check your connection.' };
  }
}

export async function loadAIStatus(ai) {
  if (ai.statusLoading) return;
  ai.statusLoading = true;
  try {
    const res = await fetch('/api/ai', { headers: { Accept: 'application/json' } });
    const j = await res.json();
    ai.status = j && j.ok ? j : { configured: false, problem: 'AI status unavailable.', providers: [] };
    if (ai.status.providers && ai.provider && !ai.status.providers.some((p) => p.id === ai.provider)) ai.provider = '';
  } catch (_) {
    ai.status = { configured: false, problem: 'AI status unavailable. If you run the site locally, restart it after adding the key.', providers: [] };
  }
  ai.statusLoading = false;
}

// root: the freshly rendered #ai-root element.
// getCtx(): { pair, tf, context } at the moment of the click.
export function mountAI(root, ai, getCtx) {
  if (!root) return;
  const $ = (id) => root.querySelector(`#${id}`) || document.getElementById(id);
  const paint = {
    status: () => { const el = $('ai-status'); if (el) el.innerHTML = statusHtml(ai); },
    plan: () => { const el = $('ai-plan'); if (el) el.innerHTML = planHtml(ai); },
    explain: () => { const el = $('ai-explain'); if (el) el.innerHTML = outHtml(ai.explain, ''); },
    news: () => { const el = $('ai-news'); if (el) el.innerHTML = newsHtml(ai); },
    chat: () => {
      const el = $('ai-chat');
      if (!el) return;
      el.innerHTML = chatHtml(ai);
      el.scrollTop = el.scrollHeight;
    }
  };

  if (!ai.status && !ai.statusLoading) {
    const pending = loadAIStatus(ai);
    paint.status();
    pending.then(() => {
      paint.status();
      if (ai.status && ai.status.needsCode && !root.querySelector('#ai-code') && root.isConnected) {
        const card = root.querySelector('.card');
        const note = card ? card.querySelector('.ai-note') : null;
        if (card && note) {
          const box = document.createElement('div');
          box.className = 'ai-code';
          box.innerHTML = `<input type="password" id="ai-code" placeholder="Access code" autocomplete="off" value="${escapeHtml(ai.code)}"><button type="button" class="tz-toggle-btn" data-ai-act="save-code">Save</button>`;
          card.insertBefore(box, note);
        }
      }
    });
  }

  const keyOf = (c) => `${c.pair}|${c.tf}`;

  async function runTask(task, box, done) {
    const c = getCtx();
    box.loading = true; box.error = '';
    done();
    const out = await callAI(ai, { task, pair: c.pair, tf: c.tf, context: c.context });
    box.loading = false;
    if (out.ok) {
      box.text = out.text;
      box.meta = metaLine(out);
      if (task === 'news') box.sources = out.sources || [];
    } else {
      box.error = out.error;
    }
    done();
  }

  // The AI builds the plan on the server from live market data. A slow answer for an earlier coin must never
  // land on the page of another coin: the plan box is captured, and the answer is dropped if the page moved on.
  async function calcPlan() {
    if (ai.plan.loading) return;
    const box = ai.plan;
    const c = getCtx();
    const k = keyOf(c);
    box.loading = true; box.error = '';
    paint.plan();
    const out = await callAI(ai, { task: 'tradeplan', pair: c.pair, tf: c.tf, preset: ai.preset });
    box.loading = false;
    if (ai.plan !== box || keyOf(getCtx()) !== k) { if (ai.plan === box) paint.plan(); return; }
    if (out.ok && out.plan) { box.data = out; box.error = ''; } else { box.error = out.error || 'Plan unavailable.'; }
    paint.plan();
  }

  async function ask() {
    const input = $('ai-q');
    const q = input ? input.value.trim() : '';
    if (!q || ai.asking) return;
    const history = ai.chat.filter((m) => m.role === 'user' || m.role === 'assistant').slice(-4);
    const chat = ai.chat;
    chat.push({ role: 'user', content: q });
    if (input) input.value = '';
    ai.asking = true;
    paint.chat();
    const c = getCtx();
    const k = keyOf(c);
    const out = await callAI(ai, { task: 'ask', pair: c.pair, tf: c.tf, context: c.context, question: q, history, rag: ai.useNews });
    ai.asking = false;
    if (ai.chat !== chat || keyOf(getCtx()) !== k) return;   // another coin / timeframe: this answer no longer fits the page
    chat.push({ role: 'assistant', content: out.ok ? out.text : `⚠ ${out.error}` });
    paint.chat();
  }

  async function testProvider() {
    if (ai.test.loading) return;
    ai.test = { loading: true, msg: '', ok: true };
    paint.status();
    const out = await callAI(ai, { task: 'test' });
    ai.test = out.ok
      ? { loading: false, ok: true, msg: `${out.provider} · ${out.model} answered in ${out.ms} ms` }
      : { loading: false, ok: false, msg: out.error };
    paint.status();
  }

  root.addEventListener('click', (e) => {
    const btn = e.target.closest ? e.target.closest('[data-ai-act]') : null;
    if (!btn || !root.contains(btn)) return;
    const act = btn.dataset.aiAct;
    if (act === 'explain') runTask('explain', ai.explain, paint.explain);
    else if (act === 'news') runTask('news', ai.news, paint.news);
    else if (act === 'ask') ask();
    else if (act === 'plan-calc') calcPlan();
    else if (act === 'plan-copy') {
      const c = getCtx();
      const text = planText(c.pair, ai.plan.data && ai.plan.data.market ? ai.plan.data.market.tfs : [], ai.plan.data);
      const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy plan'; }, 1500); };
      try { navigator.clipboard.writeText(text).then(done, () => { btn.textContent = 'Copy failed'; }); } catch (_) { btn.textContent = 'Copy failed'; }
    } else if (act === 'test') testProvider();
    else if (act === 'lang-si' || act === 'lang-en') {
      ai.lang = act === 'lang-en' ? 'en' : 'si';
      lsSet(LS_LANG, ai.lang);
      root.querySelectorAll('[data-ai-act^="lang-"]').forEach((b) => b.classList.toggle('ai-lang-on', b.dataset.aiAct === `lang-${ai.lang}`));
    } else if (act === 'save-code') {
      const el = $('ai-code');
      ai.code = el ? el.value.trim() : '';
      lsSet(LS_CODE, ai.code);
      btn.textContent = 'Saved';
      setTimeout(() => { btn.textContent = 'Save'; }, 1500);
    }
  });
  root.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'ai-provider') { ai.provider = t.value; lsSet(LS_PROVIDER, ai.provider); ai.test = { loading: false, msg: '', ok: true }; paint.status(); }
    else if (t.id === 'ai-preset') { ai.preset = Object.prototype.hasOwnProperty.call(PLAN_PRESETS, t.value) ? t.value : 'Day'; lsSet(LS_PRESET, ai.preset); }
    else if (t.id === 'ai-rag') { ai.useNews = !!t.checked; }
  });
  const q = $('ai-q');
  if (q) q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } });
}
