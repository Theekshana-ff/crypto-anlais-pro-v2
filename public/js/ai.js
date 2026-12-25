// AI Analyst page (v2.47.0): AI-written trade plan (Entry / SL / TP), explain, news summary, Q&A with news (RAG),
// and a provider switcher. The browser only talks to /api/ai on this site; keys live on the server.
import { escapeHtml } from './coins.js';
import { PLAN_PRESETS, fmtPrice, planText, replayVerdict, planAgeMin, orderLabel, planStatus, loadPlanHistory, savePlanHistory, planRecord, evaluatePlanOutcome } from './aiplan.js';
import { mountRiskCalc } from './risk.js';
import { nextEvent } from './events.js';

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
    hist: { list: loadPlanHistory(), checking: false, msg: '' },
    explain: emptyBox(),
    multi: { loading: false, error: '', data: null },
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
    confluenceNote: 'Describes the chart now. Tested on 10 coins 2023-2026: price went the way of the score only 43-50% of the time, so never use it as a reason to enter.',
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
    if (bits.length) rows.push(`<div><b>Futures</b>${d.source ? ` (${escapeHtml(String(d.source))})` : ''} ${bits.map((x) => escapeHtml(x)).join(' · ')}</div>`);
  } else rows.push('<div><b>Futures</b> data not reachable</div>');
  const ob = m.orderBook;
  if (ob && ob.imbalance1pct != null) rows.push(`<div><b>Order book</b> imbalance ${ob.imbalance1pct > 0 ? '+' : ''}${escapeHtml(String(ob.imbalance1pct))}% within 1%</div>`);
  rows.push(`<div><b>News</b> ${r.news && r.news.used ? 'used' : 'not available'}${r.news && r.news.scraped ? ` · ${escapeHtml(String(r.news.scraped))} page(s) read` : ''}</div>`);
  return `<details class="ai-data"><summary>Data the AI used</summary><div class="ai-engines">${rows.join('')}</div></details>`;
}

const STATE_ICON = { ok: '✅', against: '❌', neutral: '➖', na: '▫️' };
function verifyHtml(p) {
  const v = p.verification;
  if (!v) return '';
  const rows = v.groups.map((g) => `<li>${STATE_ICON[g.state] || '➖'} <b>${escapeHtml(g.label)}</b>: ${escapeHtml(g.state === 'na' ? 'data නෑ' : g.note)}</li>`).join('');
  return `<details class="ai-data" open><summary>Data check (app එකම ගණනය කළා, AI නෙවෙයි) · ${v.aligned}/${v.available} එකඟ${v.against ? ' · ' + v.against + ' විරුද්ධ' : ''}</summary><ul class="ai-list">${rows}</ul>` +
    `<div class="ai-meta">AI කියපු groups ${p.claimedGroups ?? '?'}ක්; data වලින් තහවුරු වුණේ ${v.aligned}ක්. Grade එක data අනුව සීමා කරනවා (max ${escapeHtml(v.cap)}).</div></details>`;
}

function statusLineHtml(r, price) {
  const st = planStatus(r.plan, price, { ageMin: planAgeMin(r), validForMin: r.plan && r.plan.validForMin });
  if (!st) return '';
  return `<div class="ai-status ${st.cls}" data-plan-status="1">📍 ${escapeHtml(st.text)}</div>`;
}

const RES_TXT = { pending: 'Entry බලාපොරොත්තුවෙන්', missed: 'Missed (fill වුණේ නෑ)', open: 'Open', SL: 'SL ❌', TP1: 'TP1 ✅', TP2: 'TP2 ✅✅', TP3: 'TP3 ✅✅✅' };
function histHtml(ai) {
  const h = ai.hist.list;
  const head = '<div class="card-title-row"><div class="card-title">📒 Plan history · results</div>' +
    (h.length ? `<button type="button" class="tz-toggle-btn" data-ai-act="hist-check"${ai.hist.checking ? ' disabled' : ''}>${ai.hist.checking ? '…' : 'Check results'}</button>` : '') + '</div>';
  if (!h.length) return `${head}<div class="ai-empty">LONG / SHORT plan එකක් calculate කළාම මෙතන සේව් වෙනවා. පසුව "Check results" එබුවාම candles වලින් SL / TP වුණාද කියලා බලනවා.</div>`;
  const done = h.filter((x) => x.result && ['SL', 'TP1', 'TP2', 'TP3'].includes(x.result.state));
  const wins = done.filter((x) => x.result.state !== 'SL').length;
  const sumR = done.reduce((a, x) => a + (x.result.r || 0), 0);
  const sum = done.length ? `<div class="ai-meta">ඉවර වූ plans ${done.length}: ✅ ${wins} · ❌ ${done.length - wins} · total ${sumR >= 0 ? '+' : ''}${sumR.toFixed(1)}R (fees නැතිව).${done.length < 20 ? ' Sample පොඩියි — win rate එකට විශ්වාස කරන්න බෑ.' : ''}</div>` : '';
  const rows = h.slice(-8).reverse().map((x) => `<div class="ai-lv"><span>${escapeHtml(x.pair.replace(/USDT$/, ''))} ${escapeHtml(x.action)} ${escapeHtml(x.grade || '')} · ${new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><b>${x.result ? escapeHtml(RES_TXT[x.result.state] || x.result.state) + (x.result.r ? ' ' + (x.result.r > 0 ? '+' : '') + x.result.r + 'R' : '') : '–'}</b></div>`).join('');
  return `${head}<div class="ai-levels">${rows}</div>${sum}${ai.hist.msg ? `<div class="ai-help">${escapeHtml(ai.hist.msg)}</div>` : ''}` +
    '<div class="ai-meta">Candle replay: SL සහ target එකම candle එකේ නම් SL ලෙස ගණන්. Slippage / fees නැහැ.</div>';
}

function replayHtml(r) {
  if (!r.plan || r.plan.action === 'WAIT') return '';
  const s = r.replay, title = '🎲 මේ trade එක 10,000 පාරක් replay කළා';
  if (!s) return `<div class="ai-replay"><b>${title}</b><div class="ai-meta">මේ coin එකේ candles මදි නිසා replay කරන්න බැරි වුණා.</div></div>`;
  const v = replayVerdict(s), n = (x) => Math.round(x * 100).toLocaleString('en-US');
  const bar = s.filled ? `<div class="ai-odds" role="img" aria-label="TP1 ${s.tp1Pct}%, SL ${s.slPct}%, neither ${s.openPct}%"><i class="w" style="width:${s.tp1Pct}%"></i><i class="o" style="width:${s.openPct}%"></i><i class="l" style="width:${s.slPct}%"></i></div>` : '';
  const rows = s.filled ? `<div class="ai-levels">${levelRow('✅ TP1 මුලින් වැදුණා', `${s.tp1Pct}%`, 'ai-tp')}${levelRow('❌ SL මුලින් වැදුණා', `${s.slPct}%`, 'ai-sl')}` +
    levelRow(`⏳ පැය ${s.hours}කින් දෙකම නැහැ`, `${s.openPct}%`) + (s.tp2Pct != null ? levelRow('TP2 එකටත් ගියා', `${s.tp2Pct}%`) : '') +
    (s.fillPct < 100 ? levelRow('Entry එක fill වුණා', `${n(s.fillPct)} / 10,000`) : '') +
    levelRow('ලාභ-පාඩු සමාන වෙන්න ඕන TP1', `${s.needPct}% (ඉවර වුණු trades වලින්)`) + levelRow('Trade එකකට සාමාන්‍යය (fees එක්ක)', `${s.avgR > 0 ? '+' : ''}${s.avgR}R`) + '</div>' : '';
  return `<div class="ai-replay"><b>${title}</b>${bar}${rows}<div class="ai-status ${v.cls}">${escapeHtml(v.text)}</div>` +
    `<div class="ai-meta">මේ coin එකේම අන්තිම ${escapeHtml(s.tf)} candles ${s.candles}න් හදපු අනුකරණයක්, අනාවැකියක් නෙවෙයි. News එකක් ආවොත් වෙනස් වෙනවා. පරණ data වල මේ ප්‍රතිශත ඇත්තට ළඟයි, ඒත් හොඳ trades තෝරලා දෙන්නේ නැහැ.</div></div>`;
}

function planHtml(ai, price) {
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
  const bad = p.action !== 'WAIT' && (replayVerdict(r.replay) || {}).skip
    ? `<div class="ai-skip" role="alert"><b>⛔ මේ trade එක ගන්න එපා</b><span>10,000 replay එකේ fees එක්ක පාඩුයි: TP1 ${r.replay.tp1Pct}%, SL ${r.replay.slPct}%.</span></div>` : '';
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
  const q = r.quality || {};
  const chips = `<div class="ai-chips">${[['futures', 'Futures'], ['liveFlow', 'Live prints'], ['orderBook', 'Order book']].map(([k, l]) => `<span class="badge ${q[k] ? 'badge-green' : 'badge-amber'}">${l} ${q[k] ? '✓' : '✗'}</span>`).join(' ')}${p.validForMin ? ` <span class="badge badge-gray">valid ~${p.validForMin >= 60 ? Math.round(p.validForMin / 60) + ' h' : p.validForMin + ' min'}</span>` : ''}${p.event ? ` <span class="badge badge-red">${escapeHtml(p.event.name)} ${p.event.minutes >= 0 ? 'in ' + p.event.minutes + ' min' : Math.abs(p.event.minutes) + ' min ago'}</span>` : ''}</div>`;
  return `${controls}${bad}${head}${chips}${p.action !== 'WAIT' ? statusLineHtml(r, price) : ''}${p.summary ? `<p class="ai-why">${escapeHtml(p.summary)}</p>` : ''}${table}${rejected}${replayHtml(r)}` +
    (p.invalidation ? `<p class="ai-why"><b>Cancels the plan:</b> ${escapeHtml(p.invalidation)}</p>` : '') +
    `${verifyHtml(p)}${factors}${risks}${basis}${warn}${dataHtml(r)}${meta}${acts}`;
}

function multiHtml(box) {
  if (!box) return '<div class="ai-empty">Run independent analyses using the current market snapshot. Available configured providers determine how many analysts can run.</div>';
  if (box.loading) return '<div class="ai-help">Running independent AI analysts…</div>';
  if (box.error) return `<div class="ai-error">${escapeHtml(box.error)}</div>`;
  const d = box.data;
  if (!d) return '<div class="ai-empty">Three analysts review the same market snapshot independently. No provider is treated as a guaranteed source of truth.</div>';
  const vote = d.votes || {};
  const cards = (d.analysts || []).map(a => `<div class="ai-help"><b>Analyst ${escapeHtml(a.analyst)} · ${escapeHtml(a.provider || 'unknown')}</b>${a.model ? ` · ${escapeHtml(a.model)}` : ''}<p>${escapeHtml(a.text || a.error || 'Unavailable')}</p></div>`).join('');
  return `<div class="ai-plan-head"><span class="badge badge-gray">Consensus: ${escapeHtml(d.consensus || 'NO CONSENSUS')}</span><span class="badge badge-gray">${Number(d.completed) || 0}/${Number(d.requested) || 0} completed</span></div><div class="ai-meta">Votes · LONG ${Number(vote.LONG) || 0} · SHORT ${Number(vote.SHORT) || 0} · WAIT ${Number(vote.WAIT) || 0}</div>${cards}<div class="ai-meta">${escapeHtml(d.note || 'Model agreement is not a win probability.')}</div>`;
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
        <div id="ai-plan">${planHtml(ai, null)}</div>
        <div id="ai-risk" class="ai-risk"></div>
      </section>

      <section class="card"><div id="ai-hist">${histHtml(ai)}</div></section>

      <section class="card">
        <div class="card-title-row">
          <div class="card-title">🧠 Three Independent AI Analysts</div>
          <button type="button" class="tz-toggle-btn" data-ai-act="multi-analysis">Run 3 Analysts</button>
        </div>
        <div id="ai-multi">${multiHtml(ai.multi)}</div>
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
    const res = await fetch('/api/ai', { signal: AbortSignal.timeout(75000), method: 'POST', headers, body: JSON.stringify({ ...payload, lang: ai.lang, provider: ai.provider || undefined }) });
    let j = null;
    try { j = await res.json(); } catch (_) {}
    if (j && j.ok) return j;
    return { ok: false, error: (j && j.error) || `Request failed (HTTP ${res.status}).` };
  } catch (e) {
    if (e && e.name === 'TimeoutError') return { ok: false, error: 'The AI took too long to answer. Please try again.' };
    return { ok: false, error: 'Could not reach the server. Check your connection.' };
  }
}

export async function loadAIStatus(ai) {
  if (ai.statusLoading) return;
  ai.statusLoading = true;
  try {
    const res = await fetch('/api/ai', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    const j = await res.json();
    ai.status = j && j.ok ? j : { configured: false, problem: 'AI status unavailable.', providers: [] };
    if (ai.status.providers && ai.provider && !ai.status.providers.some((p) => p.id === ai.provider)) ai.provider = '';
  } catch (_) {
    ai.status = { configured: false, problem: 'AI status unavailable. If you run the site locally, restart it after adding the key.', providers: [] };
  }
  ai.statusLoading = false;
}

let mounted = null;
// root: the freshly rendered #ai-root element.
// getCtx(): { pair, tf, context } at the moment of the click.
export function mountAI(root, ai, getCtx) {
  if (!root) return;
  const $ = (id) => root.querySelector(`#${id}`) || document.getElementById(id);
  let riskUi = null;
  const own = {
    status: () => { const el = $('ai-status'); if (el) el.innerHTML = statusHtml(ai); },
    plan: () => { const el = $('ai-plan'); if (el) el.innerHTML = planHtml(ai, getCtx().livePrice); if (riskUi) riskUi.refresh(); },
    hist: () => { const el = $('ai-hist'); if (el) el.innerHTML = histHtml(ai); },
    explain: () => { const el = $('ai-explain'); if (el) el.innerHTML = outHtml(ai.explain, ''); },
    multi: () => { const el = $('ai-multi'); if (el) el.innerHTML = multiHtml(ai.multi); },
    news: () => { const el = $('ai-news'); if (el) el.innerHTML = newsHtml(ai); },
    chat: () => {
      const el = $('ai-chat');
      if (!el) return;
      el.innerHTML = chatHtml(ai);
      el.scrollTop = el.scrollHeight;
    }
  };
  // An answer can arrive after the page was left and opened again: always paint the page that is on screen now.
  mounted = own;
  const paint = Object.fromEntries(Object.keys(own).map((k) => [k, () => mounted[k]()]));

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
    if (box.loading) return;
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

  async function runMultiAnalysis() {
    if (ai.multi.loading) return;
    const box = ai.multi;
    const c = getCtx();
    const k = keyOf(c);
    box.loading = true; box.error = ''; paint.multi();
    const out = await callAI(ai, { task: 'multi-analysis', pair: c.pair, tf: c.tf, context: c.context });
    box.loading = false;
    if (ai.multi !== box || keyOf(getCtx()) !== k) { paint.multi(); return; }
    if (out.ok) box.data = out; else box.error = out.error || 'Independent analysis failed.';
    paint.multi();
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
    const out = await callAI(ai, { task: 'tradeplan', pair: c.pair, tf: c.tf, preset: ai.preset, event: nextEvent() || undefined });
    box.loading = false;
    if (ai.plan !== box || keyOf(getCtx()) !== k) { if (ai.plan === box) paint.plan(); return; }
    if (out.ok && out.plan) {
      box.data = out; box.error = '';
      const rec = planRecord(c.pair, ai.preset, out);
      if (rec && !ai.hist.list.some((x) => x.id === rec.id)) { ai.hist.list.push(rec); ai.hist.list = ai.hist.list.slice(-30); savePlanHistory(ai.hist.list); paint.hist(); }
    } else { box.error = out.error || 'Plan unavailable.'; }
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

  // Replay the candles after each saved plan (5m candles from the site's own /api/klines).
  async function checkHistory() {
    if (ai.hist.checking) return;
    ai.hist.checking = true; ai.hist.msg = ''; paint.hist();
    const byPair = {};
    for (const x of ai.hist.list) if (!x.result || ['pending', 'open'].includes(x.result.state)) (byPair[x.pair] = byPair[x.pair] || []).push(x);
    let failed = 0;
    for (const pair of Object.keys(byPair)) {
      try {
        const res = await fetch(`/api/klines?symbol=${encodeURIComponent(pair)}&interval=5m&limit=1000`, { signal: AbortSignal.timeout(12000) });
        const rows = await res.json();
        if (!Array.isArray(rows)) throw new Error('no candles');
        const candles = rows.map((r) => ({ time: Number(r[0]), high: Number(r[2]), low: Number(r[3]) }));
        for (const x of byPair[pair]) x.result = evaluatePlanOutcome(x, candles, Date.now());
      } catch (_) { failed++; }
    }
    savePlanHistory(ai.hist.list);
    ai.hist.checking = false;
    ai.hist.msg = failed ? 'Candles ගන්න බැරි වුණා — පසුව උත්සාහ කරන්න.' : '';
    paint.hist();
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
    else if (act === 'multi-analysis') runMultiAnalysis();
    else if (act === 'news') runTask('news', ai.news, paint.news);
    else if (act === 'ask') ask();
    else if (act === 'plan-calc') calcPlan();
    else if (act === 'hist-check') checkHistory();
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
  riskUi = mountRiskCalc($('ai-risk'), () => { const p = ai.plan.data && ai.plan.data.plan; return p && p.action !== 'WAIT' && p.entry > 0 && p.sl > 0 ? { entry: p.entry, sl: p.sl } : null; });
  paint.plan(); paint.hist();
  const timer = setInterval(() => {                         // the plan is a snapshot: its status follows the live price
    if (!root.isConnected) { clearInterval(timer); return; }
    const r = ai.plan.data, el = root.querySelector('[data-plan-status]');
    if (!r || !el) return;
    const st = planStatus(r.plan, getCtx().livePrice, { ageMin: planAgeMin(r), validForMin: r.plan && r.plan.validForMin });
    if (st) { el.className = `ai-status ${st.cls}`; el.textContent = `📍 ${st.text}`; }
  }, 2000);
  const q = $('ai-q');
  if (q) q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } });
}
