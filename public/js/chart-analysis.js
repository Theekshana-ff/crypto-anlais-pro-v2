// TradingView-style Manual Chart Analysis Engine (CryptoAnlais Pro)
// Full live candlestick chart + right price axis + countdown timer + bottom time axis + 97 working drawing tools.
import { formatPrice, formatPct, escapeHtml } from './coins.js';
import { TF_MS, connectLiveKlineStream } from './api.js';

export const CA_TIMEFRAMES = ['1m', '5m', '15m', '1H', '4H', '1D', '1W'];

// Categorized Drawing Tools (matching the full toolset)
export const CA_TOOL_CATEGORIES = [
  {
    id: 'tools', title: 'Tools (9)', color: '#94a3b8',
    items: [
      { id: 'measure', label: 'Measure', mode: 'measure', pts: 2 },
      { id: 'eraser', label: 'Eraser', mode: 'eraser', pts: 0 },
      { id: 'keep_drawing', label: 'Keep drawing', mode: 'toggle' },
      { id: 'hide_drawings', label: 'Hide drawings', mode: 'toggle' },
      { id: 'lock_all', label: 'Lock all', mode: 'toggle' },
      { id: 'magnet', label: 'Weak magnet', mode: 'toggle' },
      { id: 'remove_all', label: 'Remove all', mode: 'action' },
      { id: 'zoom_in', label: 'Zoom in', mode: 'action' },
      { id: 'zoom_out', label: 'Zoom out', mode: 'action' }
    ]
  },
  {
    id: 'trend', title: 'Trend tools (17)', color: '#3b82f6',
    items: [
      { id: 'trendline', label: 'Trendline', pts: 2, color: '#eab308' },
      { id: 'ray', label: 'Ray', pts: 2, color: '#3b82f6' },
      { id: 'info_line', label: 'Info line', pts: 2, color: '#38bdf8' },
      { id: 'extended_line', label: 'Extended line', pts: 2, color: '#60a5fa' },
      { id: 'trend_angle', label: 'Trend angle', pts: 2, color: '#f59e0b' },
      { id: 'hline', label: 'Horizontal line', pts: 1, color: '#ef4444' },
      { id: 'hray', label: 'Horizontal ray', pts: 1, color: '#f97316' },
      { id: 'vline', label: 'Vertical line', pts: 1, color: '#94a3b8' },
      { id: 'crossline', label: 'Crossline', pts: 1, color: '#a855f7' },
      { id: 'parallel_channel', label: 'Parallel channel', pts: 3, color: '#3b82f6' },
      { id: 'regression', label: 'Regression', pts: 2, color: '#ec4899' },
      { id: 'flat_channel', label: 'Flat top/bottom', pts: 3, color: '#06b6d4' },
      { id: 'disjoint_channel', label: 'Disjoint channel', pts: 3, color: '#14b8a6' },
      { id: 'pitchfork', label: 'Pitchfork', pts: 3, color: '#3b82f6' },
      { id: 'schiff_pitchfork', label: 'Schiff pitchfork', pts: 3, color: '#6366f1' },
      { id: 'mod_schiff', label: 'Mod. Schiff', pts: 3, color: '#8b5cf6' },
      { id: 'inside_pitchfork', label: 'Inside pitchfork', pts: 3, color: '#0ea5e9' }
    ]
  },
  {
    id: 'fib', title: 'Gann and Fibonacci (15)', color: '#f59e0b',
    items: [
      { id: 'fib_retracement', label: 'Fib retracement', pts: 2, color: '#f59e0b' },
      { id: 'fib_extension', label: 'Fib extension', pts: 3, color: '#22c55e' },
      { id: 'fib_channel', label: 'Fib channel', pts: 3, color: '#eab308' },
      { id: 'fib_time_zone', label: 'Fib time zone', pts: 2, color: '#f59e0b' },
      { id: 'speed_fan', label: 'Speed resist. fan', pts: 2, color: '#fb923c' },
      { id: 'trend_fib_time', label: 'Trend fib time', pts: 3, color: '#facc15' },
      { id: 'fib_circles', label: 'Fib circles', pts: 2, color: '#f59e0b' },
      { id: 'fib_spiral', label: 'Fib spiral', pts: 2, color: '#eab308' },
      { id: 'speed_arcs', label: 'Speed arcs', pts: 2, color: '#38bdf8' },
      { id: 'fib_wedge', label: 'Fib wedge', pts: 3, color: '#fbbf24' },
      { id: 'pitchfan', label: 'Pitchfan', pts: 3, color: '#60a5fa' },
      { id: 'gann_box', label: 'Gann box', pts: 2, color: '#3b82f6' },
      { id: 'gann_fixed_square', label: 'Gann fixed square', pts: 2, color: '#6366f1' },
      { id: 'gann_square', label: 'Gann square', pts: 2, color: '#8b5cf6' },
      { id: 'gann_fan', label: 'Gann fan', pts: 2, color: '#10b981' }
    ]
  },
  {
    id: 'patterns', title: 'Patterns (14)', color: '#a855f7',
    items: [
      { id: 'xabcd', label: 'XABCD', pts: 5, color: '#a855f7', labels: ['X', 'A', 'B', 'C', 'D'] },
      { id: 'cypher', label: 'Cypher', pts: 5, color: '#c084fc', labels: ['X', 'A', 'B', 'C', 'D'] },
      { id: 'head_shoulders', label: 'Head and shoulders', pts: 7, color: '#f43f5e', labels: ['1', 'LS', '2', 'H', '3', 'RS', '4'] },
      { id: 'abcd', label: 'ABCD', pts: 4, color: '#8b5cf6', labels: ['A', 'B', 'C', 'D'] },
      { id: 'triangle_pat', label: 'Triangle pattern', pts: 4, color: '#06b6d4', labels: ['A', 'B', 'C', 'D'] },
      { id: 'three_drives', label: 'Three drives', pts: 6, color: '#ec4899', labels: ['1', 'A', '2', 'B', '3', 'C'] },
      { id: 'elliott_12345', label: 'Elliott 12345', pts: 6, color: '#3b82f6', labels: ['0', '1', '2', '3', '4', '5'] },
      { id: 'elliott_abc', label: 'Elliott ABC', pts: 4, color: '#22c55e', labels: ['0', 'A', 'B', 'C'] },
      { id: 'elliott_abcde', label: 'Elliott ABCDE', pts: 6, color: '#14b8a6', labels: ['0', 'A', 'B', 'C', 'D', 'E'] },
      { id: 'elliott_wxy', label: 'Elliott WXY', pts: 4, color: '#f59e0b', labels: ['0', 'W', 'X', 'Y'] },
      { id: 'elliott_wxyxz', label: 'Elliott WXYXZ', pts: 6, color: '#fb923c', labels: ['0', 'W', 'X', 'Y', 'X', 'Z'] },
      { id: 'cyclic_lines', label: 'Cyclic lines', pts: 2, color: '#94a3b8' },
      { id: 'time_cycles', label: 'Time cycles', pts: 2, color: '#38bdf8' },
      { id: 'sine_line', label: 'Sine line', pts: 2, color: '#a855f7' }
    ]
  },
  {
    id: 'forecast', title: 'Forecasting and measurement (12)', color: '#22c55e',
    items: [
      { id: 'long_pos', label: 'Long position', pts: 1, color: '#22c55e' },
      { id: 'short_pos', label: 'Short position', pts: 1, color: '#ef4444' },
      { id: 'pos_forecast', label: 'Position forecast', pts: 2, color: '#10b981' },
      { id: 'bar_pattern', label: 'Bar pattern', pts: 2, color: '#38bdf8' },
      { id: 'ghost_feed', label: 'Ghost feed', pts: 2, color: '#94a3b8' },
      { id: 'sector', label: 'Sector', pts: 2, color: '#22c55e' },
      { id: 'anchored_vwap', label: 'Anchored VWAP', pts: 1, color: '#a855f7' },
      { id: 'fixed_vp', label: 'Fixed range VP', pts: 2, color: '#3b82f6' },
      { id: 'anchored_vp', label: 'Anchored VP', pts: 1, color: '#60a5fa' },
      { id: 'price_range', label: 'Price range', pts: 2, color: '#22c55e' },
      { id: 'date_range', label: 'Date range', pts: 2, color: '#3b82f6' },
      { id: 'date_price', label: 'Date and price', pts: 2, color: '#06b6d4' }
    ]
  },
  {
    id: 'shapes', title: 'Geometric shapes (16)', color: '#ef4444',
    items: [
      { id: 'brush', label: 'Brush', mode: 'freehand', color: '#eab308' },
      { id: 'highlighter', label: 'Highlighter', mode: 'freehand', color: '#fde047' },
      { id: 'arrow_marker', label: 'Arrow marker', pts: 2, color: '#3b82f6' },
      { id: 'arrow', label: 'Arrow', pts: 2, color: '#f59e0b' },
      { id: 'mark_up', label: 'Mark up', pts: 1, color: '#22c55e' },
      { id: 'mark_down', label: 'Mark down', pts: 1, color: '#ef4444' },
      { id: 'rectangle', label: 'Rectangle', pts: 2, color: '#3b82f6' },
      { id: 'rotated_rect', label: 'Rotated rect', pts: 3, color: '#6366f1' },
      { id: 'path', label: 'Path', mode: 'poly', color: '#38bdf8' },
      { id: 'circle', label: 'Circle', pts: 2, color: '#ef4444' },
      { id: 'ellipse', label: 'Ellipse', pts: 2, color: '#f97316' },
      { id: 'polyline', label: 'Polyline', mode: 'poly', color: '#14b8a6' },
      { id: 'triangle', label: 'Triangle', pts: 3, color: '#22c55e' },
      { id: 'arc', label: 'Arc', pts: 2, color: '#a855f7' },
      { id: 'curve', label: 'Curve', pts: 2, color: '#ec4899' },
      { id: 'double_curve', label: 'Double curve', pts: 3, color: '#f43f5e' }
    ]
  },
  {
    id: 'annotation', title: 'Annotation (14)', color: '#06b6d4',
    items: [
      { id: 'text', label: 'Text', pts: 1, prompt: true, color: '#e2e8f0' },
      { id: 'anchored_text', label: 'Anchored text', pts: 1, prompt: true, color: '#93c5fd' },
      { id: 'note', label: 'Note', pts: 1, prompt: true, color: '#fbbf24' },
      { id: 'price_note', label: 'Price note', pts: 1, prompt: true, color: '#38bdf8' },
      { id: 'pin', label: 'Pin', pts: 1, color: '#f43f5e' },
      { id: 'table', label: 'Table', pts: 1, prompt: true, color: '#94a3b8' },
      { id: 'callout', label: 'Callout', pts: 2, prompt: true, color: '#3b82f6' },
      { id: 'comment', label: 'Comment', pts: 1, prompt: true, color: '#22c55e' },
      { id: 'price_label', label: 'Price label', pts: 1, color: '#2563eb' },
      { id: 'signpost', label: 'Signpost', pts: 1, prompt: true, color: '#f59e0b' },
      { id: 'flag_mark', label: 'Flag mark', pts: 1, color: '#ef4444' },
      { id: 'image', label: 'Image', pts: 1, color: '#a855f7' },
      { id: 'post', label: 'Post', pts: 1, prompt: true, color: '#14b8a6' },
      { id: 'idea', label: 'Idea', pts: 1, prompt: true, color: '#eab308' }
    ]
  }
];

const TOOL_MAP = new Map();
for (const cat of CA_TOOL_CATEGORIES) {
  for (const item of cat.items) TOOL_MAP.set(item.id, { ...item, cat: cat.id });
}
TOOL_MAP.set('cursor', { id: 'cursor', label: 'Crosshair / Pan', mode: 'cursor', pts: 0 });

const PALETTE = ['#eab308', '#3b82f6', '#22c55e', '#ef4444', '#a855f7', '#06b6d4', '#f97316', '#ffffff'];

// Compact crisp SVG icons for toolbar & drawer
function toolIconSvg(id) {
  const s = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  switch (id) {
    case 'cursor': return `<svg viewBox="0 0 24 24" ${s}><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/></svg>`;
    case 'trendline': case 'ray': case 'extended_line': return `<svg viewBox="0 0 24 24" ${s}><line x1="4" y1="19" x2="20" y2="5"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="7" r="2"/></svg>`;
    case 'hline': case 'hray': return `<svg viewBox="0 0 24 24" ${s}><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2.2"/></svg>`;
    case 'vline': return `<svg viewBox="0 0 24 24" ${s}><line x1="12" y1="3" x2="12" y2="21"/><circle cx="12" cy="12" r="2.2"/></svg>`;
    case 'crossline': return `<svg viewBox="0 0 24 24" ${s}><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><circle cx="12" cy="12" r="2"/></svg>`;
    case 'fib_retracement': case 'fib_extension': case 'fib_channel': return `<svg viewBox="0 0 24 24" ${s}><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="7" cy="6" r="1.5"/><circle cx="17" cy="18" r="1.5"/></svg>`;
    case 'long_pos': return `<svg viewBox="0 0 24 24" ${s}><rect x="4" y="4" width="16" height="9" fill="rgba(34,197,94,0.25)" stroke="#22c55e"/><rect x="4" y="13" width="16" height="7" fill="rgba(239,68,68,0.25)" stroke="#ef4444"/></svg>`;
    case 'short_pos': return `<svg viewBox="0 0 24 24" ${s}><rect x="4" y="4" width="16" height="7" fill="rgba(239,68,68,0.25)" stroke="#ef4444"/><rect x="4" y="11" width="16" height="9" fill="rgba(34,197,94,0.25)" stroke="#22c55e"/></svg>`;
    case 'rectangle': case 'rotated_rect': case 'gann_box': return `<svg viewBox="0 0 24 24" ${s}><rect x="4" y="6" width="16" height="12" rx="1"/><circle cx="4" cy="6" r="1.5"/><circle cx="20" cy="18" r="1.5"/></svg>`;
    case 'circle': case 'ellipse': case 'fib_circles': return `<svg viewBox="0 0 24 24" ${s}><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/></svg>`;
    case 'triangle': case 'triangle_pat': return `<svg viewBox="0 0 24 24" ${s}><polygon points="12,4 20,19 4,19"/></svg>`;
    case 'brush': case 'highlighter': return `<svg viewBox="0 0 24 24" ${s}><path d="M18 4l2 2-9 9-3 1 1-3 9-9z"/><path d="M4 20c2 0 4-1 5-3"/></svg>`;
    case 'text': case 'anchored_text': case 'note': case 'price_note': return `<svg viewBox="0 0 24 24" ${s}><path d="M5 6h14"/><path d="M12 6v13"/><path d="M9 19h6"/></svg>`;
    case 'measure': case 'price_range': case 'date_range': case 'date_price': return `<svg viewBox="0 0 24 24" ${s}><path d="M4 20L20 4"/><path d="M14 4h6v6"/><path d="M10 20H4v-6"/></svg>`;
    case 'eraser': return `<svg viewBox="0 0 24 24" ${s}><path d="M20 20H7L3 16l9-9 8 8-5 5"/></svg>`;
    case 'magnet': return `<svg viewBox="0 0 24 24" ${s}><path d="M6 4v8a6 6 0 0 0 12 0V4"/><line x1="6" y1="8" x2="10" y2="8"/><line x1="14" y1="8" x2="18" y2="8"/></svg>`;
    case 'lock_all': return `<svg viewBox="0 0 24 24" ${s}><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
    case 'hide_drawings': return `<svg viewBox="0 0 24 24" ${s}><path d="M3 12s4-7 9-7 9 7 9 7-4 7-9 7-9-7-9-7z"/><line x1="3" y1="3" x2="21" y2="21"/></svg>`;
    case 'remove_all': return `<svg viewBox="0 0 24 24" ${s}><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>`;
    case 'zoom_in': return `<svg viewBox="0 0 24 24" ${s}><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`;
    case 'zoom_out': return `<svg viewBox="0 0 24 24" ${s}><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`;
    case 'arrow': case 'arrow_marker': return `<svg viewBox="0 0 24 24" ${s}><line x1="5" y1="19" x2="19" y2="5"/><polyline points="11 5 19 5 19 13"/></svg>`;
    case 'mark_up': return `<svg viewBox="0 0 24 24" ${s}><polygon points="12,4 19,13 14,13 14,20 10,20 10,13 5,13"/></svg>`;
    case 'mark_down': return `<svg viewBox="0 0 24 24" ${s}><polygon points="12,20 19,11 14,11 14,4 10,4 10,11 5,11"/></svg>`;
    case 'parallel_channel': case 'regression': case 'flat_channel': return `<svg viewBox="0 0 24 24" ${s}><line x1="4" y1="15" x2="17" y2="5"/><line x1="7" y1="19" x2="20" y2="9"/></svg>`;
    case 'pitchfork': case 'schiff_pitchfork': case 'mod_schiff': case 'inside_pitchfork': return `<svg viewBox="0 0 24 24" ${s}><line x1="4" y1="20" x2="20" y2="4"/><line x1="8" y1="10" x2="18" y2="2"/><line x1="14" y1="16" x2="22" y2="8"/></svg>`;
    case 'callout': case 'comment': case 'price_label': return `<svg viewBox="0 0 24 24" ${s}><path d="M21 14a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/></svg>`;
    case 'more': return `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`;
    default: return `<svg viewBox="0 0 24 24" ${s}><polyline points="4 17 9 10 14 14 20 6"/><circle cx="9" cy="10" r="1.5"/><circle cx="14" cy="14" r="1.5"/></svg>`;
  }
}

const LEFT_BAR_TOOLS = ['cursor', 'trendline', 'hline', 'fib_retracement', 'long_pos', 'rectangle', 'brush', 'text', 'more'];

// Render HTML shell for the Chart Analysis page
export function renderChartAnalysisPage({ coin, tf, isLive, isStale }) {
  const chgCls = coin.change >= 0 ? 'up' : 'down';
  const HAMBURGER_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;
  const SEARCH_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`;

  return `
    <div class="ca-shell" id="ca-shell">
      <header class="ca-header">
        <div class="ca-header-left">
          <button class="menu-btn menu-btn-inline" data-action="open-drawer" aria-label="Open menu">${HAMBURGER_SVG}</button>
          <div class="ca-title">Chart Analysis</div>
        </div>
        <div class="ca-live-pill ${isLive ? '' : 'offline'}" id="ca-live-pill">
          <span class="ca-live-dot"></span>
          <span id="ca-live-text">${isLive ? 'Live' : 'Offline'}</span>
        </div>
      </header>

      <div class="search-wrap" data-search-container="1">
        <div class="coin-bar-card">
          <div class="coin-bar-left">
            ${SEARCH_SVG}
            <input type="text" class="coin-bar-input" data-coin-search="1" value="${escapeHtml(coin.base)}/USDT" placeholder="Search coin (BTC, ETH, SOL, PEPE...)" autocomplete="off" spellcheck="false" />
          </div>
          <div class="coin-bar-right">
            <span class="live-price-val" data-live-price="1">${formatPrice(coin.price)}</span>
            <span class="live-pct-val ${chgCls}" data-live-pct="1">${formatPct(coin.change)}</span>
          </div>
        </div>
        <div class="search-dropdown hidden" data-search-dropdown="1"></div>
      </div>

      <div class="ca-tf-bar" role="tablist" aria-label="Chart timeframes">
        ${CA_TIMEFRAMES.map(t => `<button type="button" class="ca-tf-btn ${t === tf ? 'active' : ''}" data-ca-tf="${t}">${t}</button>`).join('')}
      </div>

      <section class="ca-stage" id="ca-stage">
        <div class="ca-ohlc-overlay" id="ca-ohlc"></div>
        <div class="ca-left-bar" id="ca-left-bar">
          ${LEFT_BAR_TOOLS.map(id => {
            const info = id === 'more' ? { label: 'All Drawing Tools' } : (TOOL_MAP.get(id) || { label: id });
            return `<button type="button" class="ca-tool-icon-btn ${id === 'cursor' ? 'active' : ''}" data-ca-quick="${id}" title="${escapeHtml(info.label)}">${toolIconSvg(id)}</button>`;
          }).join('')}
        </div>
        <div class="ca-sel-bar hidden" id="ca-sel-bar">
          ${PALETTE.map(c => `<button type="button" class="ca-color-dot" style="background:${c}" data-ca-color="${c}" title="Color"></button>`).join('')}
          <button type="button" class="ca-sel-btn" id="ca-sel-clone" title="Duplicate">Copy</button>
          <button type="button" class="ca-sel-btn danger" id="ca-sel-del" title="Delete">Delete</button>
        </div>
        <div class="ca-status-pill hidden" id="ca-status-pill">
          <span id="ca-status-text"></span>
          <button type="button" id="ca-finish-poly" style="display:none;background:rgba(34,197,94,0.25);color:#86efac;">Done</button>
          <button type="button" id="ca-cancel-draw">Cancel</button>
        </div>
        <canvas id="ca-canvas" class="ca-canvas"></canvas>
      </section>

      <div class="ca-bottom-bar">
        <button type="button" class="ca-act-btn" id="ca-btn-tools">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
          <span>Tools</span>
        </button>
        <button type="button" class="ca-act-btn" id="ca-btn-ind">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></svg>
          <span>Indicators</span>
        </button>
        <button type="button" class="ca-act-btn" id="ca-btn-undo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>
          <span>Undo</span>
        </button>
        <button type="button" class="ca-act-btn" id="ca-btn-layers">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
          <span>Layers</span>
        </button>
        <button type="button" class="ca-act-btn" id="ca-btn-save">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
          <span>Save</span>
        </button>
      </div>
    </div>

    <div class="ca-sheet-backdrop hidden" id="ca-sheet-backdrop">
      <div class="ca-sheet" role="dialog" aria-modal="true">
        <div class="ca-sheet-head">
          <div class="ca-sheet-title" id="ca-sheet-title">Chart Analysis: all drawing tools</div>
          <button type="button" class="ca-sheet-close" id="ca-sheet-close">✕</button>
        </div>
        <div class="ca-sheet-body" id="ca-sheet-body"></div>
      </div>
    </div>
  `;
}

// ---- Indicator Helpers ----
function calcEMA(candles, period) {
  const out = new Array(candles.length).fill(null);
  if (candles.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += candles[i].close;
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < candles.length; i++) {
    prev = candles[i].close * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function calcBB(candles, period = 20, mult = 2) {
  const upper = new Array(candles.length).fill(null);
  const mid = new Array(candles.length).fill(null);
  const lower = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
    const m = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += Math.pow(candles[j].close - m, 2);
    const sd = Math.sqrt(sq / period);
    mid[i] = m; upper[i] = m + mult * sd; lower[i] = m - mult * sd;
  }
  return { upper, mid, lower };
}

function calcVWAPFrom(candles, startIdx = 0) {
  const out = new Array(candles.length).fill(null);
  let cumPV = 0, cumV = 0;
  for (let i = Math.max(0, startIdx); i < candles.length; i++) {
    const c = candles[i];
    const tp = (c.high + c.low + c.close) / 3;
    const v = Math.max(c.volume || 0, 1e-9);
    cumPV += tp * v;
    cumV += v;
    out[i] = cumPV / cumV;
  }
  return out;
}

// ---- Active Chart Controller (one instance at a time) ----
let activeCleanup = null;
export function destroyChartAnalysis() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

export function mountChartAnalysis({ pair, tf, candles: initialCandles, showToast }) {
  destroyChartAnalysis();
  const canvas = document.getElementById('ca-canvas');
  const stage = document.getElementById('ca-stage');
  const ohlcEl = document.getElementById('ca-ohlc');
  if (!canvas || !stage) return;

  const storageKey = `ca_drawings_${pair}_${tf}`;
  const indKey = 'ca_chart_indicators';

  const loadDrawings = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  };
  const loadInds = () => {
    try {
      const raw = localStorage.getItem(indKey);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && typeof obj === 'object' ? obj : { volume: true, ema20: false, ema50: false, ema200: false, bb: false, vwap: false };
    } catch (_) { return { volume: true, ema20: false, ema50: false, ema200: false, bb: false, vwap: false }; }
  };

  // Clone candles so live WebSocket ticks mutate cleanly
  const candles = (initialCandles || []).map(c => ({ ...c }));
  const stepMs = TF_MS[tf] || 3600000;

  // Viewport state: viewStart (float bar index at left edge), viewBars (number of bars visible)
  const st = {
    viewBars: Math.min(85, Math.max(35, Math.floor((candles.length || 80) * 0.45))),
    viewEnd: (candles.length || 60) + 10, // +10 future bars right margin like TradingView
    yZoom: 1.0,
    yPan: 0,
    tool: 'cursor',
    keepDrawing: false,
    hideDrawings: false,
    lockAll: false,
    magnet: false,
    drawings: loadDrawings(),
    undoStack: [],
    draft: null,        // currently being drawn object
    measureDraft: null, // temporary measure ruler
    selectedId: null,
    indicators: loadInds(),
    pointer: null,      // { x, y, barIdx, price }
    dragMode: null,     // 'pan' | 'yscale' | 'handle' | 'move' | 'freehand'
    dragInfo: null,
    wsLive: false
  };

  const PAD = { top: 28, right: 72, bottom: 26, left: 4 };

  const pushUndo = () => {
    st.undoStack.push(JSON.stringify(st.drawings));
    if (st.undoStack.length > 40) st.undoStack.shift();
  };

  const saveDrawings = (silent = false) => {
    try { localStorage.setItem(storageKey, JSON.stringify(st.drawings)); } catch (_) {}
    if (!silent && typeof showToast === 'function') showToast('Saved', `${st.drawings.length} drawing(s) saved for ${pair} ${tf}`);
  };

  // Layout & Coordinate conversions
  let W = 360, H = 480, plotW = 280, plotH = 420;
  let priceLo = 0, priceHi = 100;

  const computePriceRange = () => {
    const i0 = Math.max(0, Math.floor(st.viewEnd - st.viewBars));
    const i1 = Math.min(candles.length - 1, Math.ceil(st.viewEnd));
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= i1; i++) {
      const c = candles[i];
      if (!c) continue;
      if (c.low < lo) lo = c.low;
      if (c.high > hi) hi = c.high;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
      const last = candles[candles.length - 1];
      lo = last ? last.low * 0.99 : 0;
      hi = last ? last.high * 1.01 : 100;
    }
    const mid = (hi + lo) / 2 + st.yPan;
    const half = ((hi - lo) / 2) * 1.14 / Math.max(0.25, st.yZoom);
    priceLo = mid - half;
    priceHi = mid + half;
  };

  const xOfBar = (b) => PAD.left + ((b - (st.viewEnd - st.viewBars)) / st.viewBars) * plotW;
  const barOfX = (x) => (st.viewEnd - st.viewBars) + ((x - PAD.left) / plotW) * st.viewBars;
  const yOfPrice = (p) => PAD.top + ((priceHi - p) / Math.max(priceHi - priceLo, 1e-12)) * plotH;
  const priceOfY = (y) => priceHi - ((y - PAD.top) / plotH) * (priceHi - priceLo);

  const snapPoint = (x, y) => {
    let b = barOfX(x);
    let p = priceOfY(y);
    if (st.magnet && candles.length) {
      const idx = Math.max(0, Math.min(candles.length - 1, Math.round(b)));
      const c = candles[idx];
      if (c) {
        b = idx;
        const cands = [c.open, c.high, c.low, c.close];
        let best = cands[0], bestD = Math.abs(p - best);
        for (const v of cands) { const d = Math.abs(p - v); if (d < bestD) { bestD = d; best = v; } }
        p = best;
      }
    }
    return { barIdx: b, price: p };
  };

  const timeOfBar = (barIdx) => {
    if (!candles.length) return Date.now();
    const idx = Math.round(barIdx);
    if (idx >= 0 && idx < candles.length) return candles[idx].time;
    const last = candles[candles.length - 1];
    return last.time + (idx - (candles.length - 1)) * stepMs;
  };

  const fmtAxisTime = (ms) => {
    const d = new Date(ms);
    if (stepMs >= 86400000) {
      return `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleString('en-US', { month: 'short' })}`;
    }
    if (d.getHours() === 0 && d.getMinutes() === 0) {
      return `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleString('en-US', { month: 'short' })}`;
    }
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const fmtCountdown = () => {
    if (!candles.length) return '00:00';
    const last = candles[candles.length - 1];
    const endMs = last.closeTime || (last.time + stepMs);
    let rem = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
    if (rem === 0) {
      const now = Date.now();
      const nextClose = Math.ceil(now / stepMs) * stepMs;
      rem = Math.max(0, Math.floor((nextClose - now) / 1000));
    }
    const hrs = Math.floor(rem / 3600);
    const mins = Math.floor((rem % 3600) / 60);
    const secs = rem % 60;
    if (hrs > 0) return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const updateOHLC = (barIdx) => {
    if (!ohlcEl || !candles.length) return;
    const idx = barIdx != null ? Math.max(0, Math.min(candles.length - 1, Math.round(barIdx))) : candles.length - 1;
    const c = candles[idx];
    if (!c) return;
    const chg = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
    const cls = c.close >= c.open ? 'up' : 'down';
    ohlcEl.innerHTML = `<span><b>${escapeHtml(pair.replace(/USDT$/, '/USDT'))}</b> · ${escapeHtml(tf)} · BINANCE</span><span>O <b class="${cls}">${formatPrice(c.open)}</b> H <b class="${cls}">${formatPrice(c.high)}</b> L <b class="${cls}">${formatPrice(c.low)}</b> C <b class="${cls}">${formatPrice(c.close)}</b> <span class="${cls}">(${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)</span></span>`;
  };

  // ---- Drawing Geometry & Rendering ----
  const drawArrowHead = (ctx, x1, y1, x2, y2, size = 9) => {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - size * Math.cos(ang - Math.PI / 6), y2 - size * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x2 - size * Math.cos(ang + Math.PI / 6), y2 - size * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  };

  const drawLabelPill = (ctx, x, y, text, bg = '#2563eb', fg = '#ffffff', align = 'left') => {
    ctx.save();
    ctx.font = '700 10.5px Inter, sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 10, bh = 18;
    const rx = align === 'center' ? x - bw / 2 : (align === 'right' ? x - bw : x);
    const ry = y - bh / 2;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(rx, ry, bw, bh, 4) : ctx.rect(rx, ry, bw, bh);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rx + 5, y + 0.5);
    ctx.restore();
  };

  const renderDrawing = (ctx, d, isSelected, isDraft) => {
    if (!d || !Array.isArray(d.pts) || !d.pts.length) return;
    const col = d.color || '#3b82f6';
    const pts = d.pts.map(p => ({ x: xOfBar(p.barIdx), y: yOfPrice(p.price), barIdx: p.barIdx, price: p.price }));
    const p0 = pts[0], p1 = pts[1] || p0, p2 = pts[2] || p1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.left, PAD.top, plotW, plotH);
    ctx.clip();

    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = isSelected ? 2.4 : 1.7;
    if (isDraft) ctx.setLineDash([4, 3]);

    const t = d.type;

    if (t === 'trendline' || t === 'info_line' || t === 'trend_angle') {
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      if (t === 'info_line' || t === 'trend_angle') {
        const dp = p1.price - p0.price;
        const pct = p0.price ? (dp / p0.price) * 100 : 0;
        const bars = Math.round(p1.barIdx - p0.barIdx);
        const deg = (-Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180 / Math.PI).toFixed(1);
        const txt = t === 'trend_angle' ? `${deg}°` : `${dp >= 0 ? '+' : ''}${formatPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars} bars`;
        drawLabelPill(ctx, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2 - 14, txt, 'rgba(15,23,42,0.9)', col, 'center');
      }
    } else if (t === 'ray' || t === 'extended_line') {
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      const ext = 2500;
      const sx = t === 'extended_line' ? p0.x - (dx / len) * ext : p0.x;
      const sy = t === 'extended_line' ? p0.y - (dy / len) * ext : p0.y;
      const ex = p0.x + (dx / len) * ext;
      const ey = p0.y + (dy / len) * ext;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    } else if (t === 'hline' || t === 'hray') {
      ctx.setLineDash(isDraft ? [4, 3] : [6, 4]);
      const sx = t === 'hray' ? p0.x : PAD.left;
      ctx.beginPath(); ctx.moveTo(sx, p0.y); ctx.lineTo(PAD.left + plotW, p0.y); ctx.stroke();
      ctx.setLineDash([]);
      if (d.text) {
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillText(d.text, sx + 8, p0.y - 6);
      }
      drawLabelPill(ctx, PAD.left + plotW - 60, p0.y - 12, formatPrice(p0.price), col, '#ffffff');
    } else if (t === 'vline') {
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(p0.x, PAD.top); ctx.lineTo(p0.x, PAD.top + plotH); ctx.stroke();
    } else if (t === 'crossline') {
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(PAD.left, p0.y); ctx.lineTo(PAD.left + plotW, p0.y);
      ctx.moveTo(p0.x, PAD.top); ctx.lineTo(p0.x, PAD.top + plotH);
      ctx.stroke();
    } else if (t === 'parallel_channel' || t === 'flat_channel' || t === 'disjoint_channel') {
      const dy = p2.y - p1.y;
      const y3a = t === 'flat_channel' ? p2.y : p0.y + dy;
      const y3b = t === 'disjoint_channel' ? p2.y : p1.y + dy;
      ctx.fillStyle = col + '22';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p1.x, y3b); ctx.lineTo(p0.x, y3a);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p0.x, y3a); ctx.lineTo(p1.x, y3b); ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(p0.x, (p0.y + y3a) / 2); ctx.lineTo(p1.x, (p1.y + y3b) / 2); ctx.stroke();
    } else if (t === 'regression') {
      const b0 = Math.max(0, Math.min(candles.length - 1, Math.round(Math.min(p0.barIdx, p1.barIdx))));
      const b1 = Math.max(0, Math.min(candles.length - 1, Math.round(Math.max(p0.barIdx, p1.barIdx))));
      const n = b1 - b0 + 1;
      if (n >= 2) {
        let sx = 0, sy = 0, sxy = 0, sx2 = 0;
        for (let i = b0; i <= b1; i++) {
          const x = i - b0, y = candles[i].close;
          sx += x; sy += y; sxy += x * y; sx2 += x * x;
        }
        const m = (n * sxy - sx * sy) / Math.max(1e-9, n * sx2 - sx * sx);
        const b = (sy - m * sx) / n;
        let sq = 0;
        for (let i = b0; i <= b1; i++) sq += Math.pow(candles[i].close - (m * (i - b0) + b), 2);
        const sd = Math.sqrt(sq / n) * 2;
        const xA = xOfBar(b0), xB = xOfBar(b1);
        const yA = yOfPrice(b), yB = yOfPrice(m * (b1 - b0) + b);
        const yAu = yOfPrice(b + sd), yBu = yOfPrice(m * (b1 - b0) + b + sd);
        const yAd = yOfPrice(b - sd), yBd = yOfPrice(m * (b1 - b0) + b - sd);
        ctx.fillStyle = col + '22';
        ctx.beginPath(); ctx.moveTo(xA, yAu); ctx.lineTo(xB, yBu); ctx.lineTo(xB, yBd); ctx.lineTo(xA, yAd); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(xA, yAu); ctx.lineTo(xB, yBu); ctx.moveTo(xA, yAd); ctx.lineTo(xB, yBd); ctx.stroke();
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(xA, yA); ctx.lineTo(xB, yB); ctx.stroke();
      }
    } else if (t === 'pitchfork' || t === 'schiff_pitchfork' || t === 'mod_schiff' || t === 'inside_pitchfork') {
      let ax = p0.x, ay = p0.y;
      if (t === 'schiff_pitchfork') { ay = (p0.y + p1.y) / 2; }
      else if (t === 'mod_schiff') { ax = (p0.x + p1.x) / 2; ay = (p0.y + p1.y) / 2; }
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      const dx = mx - ax, dy = my - ay;
      const scale = 3.5;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + dx * scale, ay + dy * scale); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p1.x + dx * scale, p1.y + dy * scale); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p2.x, p2.y); ctx.lineTo(p2.x + dx * scale, p2.y + dy * scale); ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    } else if (t === 'fib_retracement') {
      const ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
      const x1 = Math.min(p0.x, p1.x), x2 = Math.max(p0.x, p1.x, p0.x + 120);
      const diff = p0.price - p1.price;
      const y618 = yOfPrice(p1.price + diff * 0.618);
      const y50 = yOfPrice(p1.price + diff * 0.5);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.fillRect(x1, Math.min(y50, y618), x2 - x1, Math.abs(y618 - y50));
      ctx.font = '600 10px Inter, sans-serif';
      for (const r of ratios) {
        const pr = p1.price + diff * r;
        const y = yOfPrice(pr);
        ctx.strokeStyle = r === 0.618 ? '#f59e0b' : (r === 0.5 ? '#3b82f6' : col + 'aa');
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        ctx.fillStyle = r === 0.618 ? '#fbbf24' : '#cbd5e1';
        ctx.fillText(`${r} (${formatPrice(pr)})`, x1 + 4, y - 3);
      }
      ctx.setLineDash([4, 4]); ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    } else if (t === 'fib_extension') {
      const diff = p1.price - p0.price;
      const ratios = [0, 0.618, 1, 1.272, 1.618, 2.618];
      const x1 = Math.min(p0.x, p1.x, p2.x), x2 = Math.max(p1.x, p2.x) + 120;
      ctx.font = '600 10px Inter, sans-serif';
      for (const r of ratios) {
        const pr = p2.price + diff * r;
        const y = yOfPrice(pr);
        ctx.strokeStyle = r >= 1 ? '#22c55e' : col;
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`${r} (${formatPrice(pr)})`, x2 - 90, y - 3);
      }
      ctx.setLineDash([4, 3]); ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    } else if (t === 'fib_channel') {
      const dy = p2.y - p1.y;
      for (const r of [0, 0.382, 0.5, 0.618, 1, 1.618]) {
        ctx.strokeStyle = r === 0.618 ? '#f59e0b' : col;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y + dy * r); ctx.lineTo(p1.x, p1.y + dy * r); ctx.stroke();
      }
    } else if (t === 'fib_time_zone' || t === 'trend_fib_time' || t === 'cyclic_lines') {
      const step = Math.max(1, Math.abs(p1.barIdx - p0.barIdx));
      const mults = t === 'cyclic_lines' ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3, 5, 8, 13, 21];
      const baseB = t === 'trend_fib_time' ? p2.barIdx : p0.barIdx;
      ctx.font = '600 10px Inter, sans-serif';
      for (const m of mults) {
        const x = xOfBar(baseB + step * m);
        ctx.beginPath(); ctx.moveTo(x, PAD.top); ctx.lineTo(x, PAD.top + plotH); ctx.stroke();
        ctx.fillText(String(m), x + 3, PAD.top + 14);
      }
    } else if (t === 'speed_fan' || t === 'gann_fan' || t === 'pitchfan' || t === 'fib_wedge') {
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const ratios = t === 'gann_fan' ? [0.25, 0.5, 0.75, 1, 1.5, 2, 3] : [0.236, 0.382, 0.5, 0.618, 0.786, 1];
      for (const r of ratios) {
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p0.x + dx * 3, p0.y + dy * r * 3); ctx.stroke();
      }
    } else if (t === 'fib_circles' || t === 'speed_arcs') {
      const rad = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      for (const r of [0.382, 0.618, 1, 1.618]) {
        ctx.beginPath();
        if (t === 'speed_arcs') ctx.arc(p0.x, p0.y, rad * r, Math.PI, 0);
        else ctx.arc(p0.x, p0.y, rad * r, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (t === 'fib_spiral') {
      const scale = Math.hypot(p1.x - p0.x, p1.y - p0.y) / 25;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.12) {
        const r = scale * Math.exp(0.22 * a);
        const x = p0.x + r * Math.cos(a), y = p0.y + r * Math.sin(a);
        if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (t === 'gann_box' || t === 'gann_fixed_square' || t === 'gann_square') {
      const rx = Math.min(p0.x, p1.x), ry = Math.min(p0.y, p1.y);
      const rw = Math.abs(p1.x - p0.x), rh = t === 'gann_fixed_square' ? rw : Math.abs(p1.y - p0.y);
      ctx.fillStyle = col + '18'; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      for (const r of [0.25, 0.5, 0.75]) {
        ctx.beginPath();
        ctx.moveTo(rx + rw * r, ry); ctx.lineTo(rx + rw * r, ry + rh);
        ctx.moveTo(rx, ry + rh * r); ctx.lineTo(rx + rw, ry + rh * r);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + rw, ry + rh); ctx.moveTo(rx + rw, ry); ctx.lineTo(rx, ry + rh); ctx.stroke();
    } else if (t === 'time_cycles') {
      const step = Math.max(12, Math.abs(p1.x - p0.x));
      for (let k = 0; k < 6; k++) {
        ctx.beginPath(); ctx.arc(p0.x + step * (k + 0.5), PAD.top + plotH, step / 2, Math.PI, 0); ctx.stroke();
      }
    } else if (t === 'sine_line') {
      const amp = (p1.y - p0.y) / 2, midY = (p0.y + p1.y) / 2;
      const period = Math.max(16, Math.abs(p1.x - p0.x) * 2);
      ctx.beginPath();
      for (let dx = 0; dx <= period * 2.5; dx += 3) {
        const x = p0.x + dx;
        const y = midY + Math.sin((dx / period) * Math.PI * 2) * amp;
        if (dx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (t === 'long_pos' || t === 'short_pos') {
      // pts: [0]=entry left, [1]=TP right, [2]=SL right
      const isLong = t === 'long_pos';
      const eP = p0.price, tpP = p1.price, slP = p2.price;
      const x1 = p0.x, x2 = Math.max(p0.x + 70, p1.x);
      const yE = yOfPrice(eP), yTP = yOfPrice(tpP), ySL = yOfPrice(slP);
      ctx.fillStyle = 'rgba(22, 163, 74, 0.22)';
      ctx.fillRect(x1, Math.min(yE, yTP), x2 - x1, Math.abs(yTP - yE));
      ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
      ctx.fillRect(x1, Math.min(yE, ySL), x2 - x1, Math.abs(ySL - yE));
      ctx.strokeStyle = '#22c55e'; ctx.strokeRect(x1, Math.min(yE, yTP), x2 - x1, Math.abs(yTP - yE));
      ctx.strokeStyle = '#ef4444'; ctx.strokeRect(x1, Math.min(yE, ySL), x2 - x1, Math.abs(ySL - yE));
      ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(x1, yE); ctx.lineTo(x2, yE); ctx.stroke();
      const risk = Math.abs(eP - slP), rew = Math.abs(tpP - eP);
      const rr = risk > 0 ? (rew / risk).toFixed(2) : '—';
      const tpPct = eP > 0 ? ((tpP - eP) / eP * 100) : 0;
      const slPct = eP > 0 ? ((slP - eP) / eP * 100) : 0;
      drawLabelPill(ctx, (x1 + x2) / 2, yTP + (isLong ? -12 : 12), `Target: ${formatPrice(tpP)} (${tpPct >= 0 ? '+' : ''}${tpPct.toFixed(2)}%)`, '#16a34a', '#ffffff', 'center');
      drawLabelPill(ctx, (x1 + x2) / 2, yE, `${isLong ? 'LONG' : 'SHORT'} · RR 1:${rr}`, '#2563eb', '#ffffff', 'center');
      drawLabelPill(ctx, (x1 + x2) / 2, ySL + (isLong ? 12 : -12), `Stop: ${formatPrice(slP)} (${slPct >= 0 ? '+' : ''}${slPct.toFixed(2)}%)`, '#dc2626', '#ffffff', 'center');
    } else if (t === 'anchored_vwap') {
      const sIdx = Math.max(0, Math.min(candles.length - 1, Math.round(p0.barIdx)));
      const vw = calcVWAPFrom(candles, sIdx);
      ctx.beginPath();
      let started = false;
      for (let i = sIdx; i < vw.length; i++) {
        if (vw[i] == null) continue;
        const x = xOfBar(i), y = yOfPrice(vw[i]);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      drawLabelPill(ctx, p0.x, p0.y - 12, 'AVWAP', col, '#ffffff');
    } else if (t === 'fixed_vp' || t === 'anchored_vp') {
      const b0 = Math.max(0, Math.min(candles.length - 1, Math.round(Math.min(p0.barIdx, t === 'anchored_vp' ? candles.length - 1 : p1.barIdx))));
      const b1 = Math.max(0, Math.min(candles.length - 1, Math.round(t === 'anchored_vp' ? candles.length - 1 : Math.max(p0.barIdx, p1.barIdx))));
      if (b1 > b0) {
        let lo = Infinity, hi = -Infinity;
        for (let i = b0; i <= b1; i++) { lo = Math.min(lo, candles[i].low); hi = Math.max(hi, candles[i].high); }
        const bins = 20, step = (hi - lo) / bins || 1;
        const vols = new Array(bins).fill(0);
        for (let i = b0; i <= b1; i++) {
          const idx = Math.min(bins - 1, Math.max(0, Math.floor((candles[i].close - lo) / step)));
          vols[idx] += candles[i].volume || 1;
        }
        const maxV = Math.max(...vols, 1);
        const pocI = vols.indexOf(maxV);
        const x0 = xOfBar(b0), wSpan = Math.max(30, (xOfBar(b1) - x0) * 0.45);
        for (let i = 0; i < bins; i++) {
          const yT = yOfPrice(lo + (i + 1) * step), yB = yOfPrice(lo + i * step);
          ctx.fillStyle = i === pocI ? 'rgba(245,158,11,0.75)' : 'rgba(59,130,246,0.38)';
          ctx.fillRect(x0, yT, (vols[i] / maxV) * wSpan, Math.max(2, yB - yT - 1));
        }
        const yPoc = yOfPrice(lo + (pocI + 0.5) * step);
        ctx.strokeStyle = '#f59e0b'; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x0, yPoc); ctx.lineTo(xOfBar(b1), yPoc); ctx.stroke();
      }
    } else if (t === 'bar_pattern' || t === 'ghost_feed') {
      const b0 = Math.max(0, Math.min(candles.length - 1, Math.round(Math.min(p0.barIdx, p1.barIdx))));
      const b1 = Math.max(0, Math.min(candles.length - 1, Math.round(Math.max(p0.barIdx, p1.barIdx))));
      const count = Math.min(25, Math.max(3, b1 - b0));
      const baseP = candles[b0] ? candles[b0].close : p0.price;
      const shiftB = Math.round(p1.barIdx) + 2;
      const shiftP = p1.price - baseP;
      for (let i = 0; i < count && b0 + i < candles.length; i++) {
        const c = candles[b0 + i];
        const x = xOfBar(shiftB + i);
        ctx.strokeStyle = c.close >= c.open ? 'rgba(34,197,94,0.6)' : 'rgba(239,68,68,0.6)';
        ctx.beginPath(); ctx.moveTo(x, yOfPrice(c.high + shiftP)); ctx.lineTo(x, yOfPrice(c.low + shiftP)); ctx.stroke();
      }
    } else if (t === 'price_range' || t === 'date_range' || t === 'date_price' || t === 'measure' || t === 'pos_forecast') {
      const rx = Math.min(p0.x, p1.x), ry = Math.min(p0.y, p1.y);
      const rw = Math.abs(p1.x - p0.x), rh = Math.abs(p1.y - p0.y);
      const dp = p1.price - p0.price;
      const pct = p0.price > 0 ? (dp / p0.price) * 100 : 0;
      const bars = Math.abs(Math.round(p1.barIdx - p0.barIdx));
      const boxCol = t === 'measure' ? (dp >= 0 ? '#22c55e' : '#ef4444') : col;
      ctx.fillStyle = boxCol + '24'; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = boxCol; ctx.strokeRect(rx, ry, rw, rh);
      const label = t === 'date_range'
        ? `${bars} bars`
        : `${dp >= 0 ? '+' : ''}${formatPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars} bars`;
      drawLabelPill(ctx, rx + rw / 2, ry - 12, label, boxCol, '#ffffff', 'center');
    } else if (t === 'rectangle' || t === 'rotated_rect') {
      const rx = Math.min(p0.x, p1.x), ry = Math.min(p0.y, p1.y);
      const rw = Math.abs(p1.x - p0.x), rh = Math.abs(p1.y - p0.y);
      ctx.fillStyle = col + '26'; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      if (d.text) {
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillStyle = col;
        ctx.fillText(d.text, rx + 6, ry + rh + 13);
      }
    } else if (t === 'circle' || t === 'ellipse' || t === 'sector' || t === 'arc') {
      const rx = Math.abs(p1.x - p0.x), ry = t === 'circle' ? rx : Math.abs(p1.y - p0.y);
      ctx.fillStyle = col + '20';
      ctx.beginPath();
      if (t === 'arc') ctx.arc(p0.x, p0.y, Math.max(8, Math.hypot(rx, ry)), Math.PI, 0);
      else ctx.ellipse(p0.x, p0.y, Math.max(4, rx), Math.max(4, ry), 0, 0, Math.PI * 2);
      if (t !== 'arc') ctx.fill();
      ctx.stroke();
    } else if (t === 'triangle') {
      ctx.fillStyle = col + '22';
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (t === 'curve' || t === 'double_curve') {
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y);
      const cx = (p0.x + p1.x) / 2, cy = Math.min(p0.y, p1.y) - 45;
      ctx.quadraticCurveTo(cx, cy, p1.x, p1.y);
      ctx.stroke();
    } else if (t === 'arrow' || t === 'arrow_marker') {
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      drawArrowHead(ctx, p0.x, p0.y, p1.x, p1.y, t === 'arrow_marker' ? 12 : 9);
    } else if (t === 'mark_up' || t === 'mark_down') {
      const dir = t === 'mark_up' ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p0.x - 8, p0.y - dir * 12);
      ctx.lineTo(p0.x + 8, p0.y - dir * 12);
      ctx.closePath(); ctx.fill();
    } else if (t === 'brush' || t === 'highlighter') {
      ctx.lineWidth = t === 'highlighter' ? 12 : 2.2;
      ctx.strokeStyle = t === 'highlighter' ? col + '55' : col;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
      ctx.stroke();
    } else if (t === 'path' || t === 'polyline' || TOOL_MAP.get(t)?.labels) {
      const labels = TOOL_MAP.get(t)?.labels;
      ctx.beginPath();
      pts.forEach((pt, idx) => { if (idx === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
      if (t === 'triangle_pat' && pts.length >= 4) ctx.closePath();
      ctx.stroke();
      if (t === 'path' && pts.length >= 2) {
        drawArrowHead(ctx, pts[pts.length - 2].x, pts[pts.length - 2].y, pts[pts.length - 1].x, pts[pts.length - 1].y, 9);
      }
      if (labels) {
        pts.forEach((pt, idx) => {
          const lb = labels[idx] || String(idx);
          drawLabelPill(ctx, pt.x, pt.y - 12, lb, 'rgba(15,23,42,0.9)', col, 'center');
        });
      }
    } else if (t === 'callout') {
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      drawLabelPill(ctx, p1.x, p1.y, d.text || 'Callout', col, '#ffffff', 'center');
    } else {
      // Text, Note, Price Label, Pin, Flag, Signpost, Idea, etc.
      const txt = t === 'price_label' ? formatPrice(p0.price)
        : (t === 'price_note' ? `${formatPrice(p0.price)} · ${d.text || 'Note'}`
        : (t === 'pin' ? '📍' : (t === 'flag_mark' ? '🚩' : (t === 'idea' ? `💡 ${d.text || 'Idea'}` : (d.text || TOOL_MAP.get(t)?.label || 'Text')))));
      drawLabelPill(ctx, p0.x, p0.y, txt, t === 'text' ? 'rgba(15,23,42,0.75)' : col, '#ffffff', 'left');
    }

    // Draw anchor handles when selected or drafting
    if ((isSelected || isDraft) && t !== 'brush' && t !== 'highlighter') {
      ctx.setLineDash([]);
      for (const pt of pts) {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  };

  // ---- Hit testing for selection / eraser / dragging ----
  const distToSeg = (px, py, x1, y1, x2, y2) => {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  };

  const hitTestDrawing = (x, y) => {
    if (st.hideDrawings) return null;
    for (let i = st.drawings.length - 1; i >= 0; i--) {
      const d = st.drawings[i];
      const pts = d.pts.map(p => ({ x: xOfBar(p.barIdx), y: yOfPrice(p.price) }));
      for (let h = 0; h < pts.length; h++) {
        if (Math.hypot(x - pts[h].x, y - pts[h].y) <= 11) return { drawing: d, handleIdx: h };
      }
      if (d.type === 'hline' || d.type === 'hray') {
        if (Math.abs(y - pts[0].y) <= 9) return { drawing: d, handleIdx: -1 };
      } else if (d.type === 'vline') {
        if (Math.abs(x - pts[0].x) <= 9) return { drawing: d, handleIdx: -1 };
      } else if (d.type === 'long_pos' || d.type === 'short_pos') {
        const x1 = pts[0].x, x2 = Math.max(pts[0].x + 70, pts[1].x);
        const yMin = Math.min(pts[0].y, pts[1].y, pts[2].y), yMax = Math.max(pts[0].y, pts[1].y, pts[2].y);
        if (x >= x1 && x <= x2 && y >= yMin && y <= yMax) return { drawing: d, handleIdx: -1 };
      } else if (d.type === 'rectangle' || d.type === 'price_range' || d.type === 'date_range' || d.type === 'date_price' || d.type === 'gann_box') {
        const x1 = Math.min(pts[0].x, pts[1].x), x2 = Math.max(pts[0].x, pts[1].x);
        const y1 = Math.min(pts[0].y, pts[1].y), y2 = Math.max(pts[0].y, pts[1].y);
        if (x >= x1 - 6 && x <= x2 + 6 && y >= y1 - 6 && y <= y2 + 6) return { drawing: d, handleIdx: -1 };
      } else if (pts.length >= 2) {
        for (let k = 0; k < pts.length - 1; k++) {
          if (distToSeg(x, y, pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y) <= 9) return { drawing: d, handleIdx: -1 };
        }
      } else if (pts.length === 1) {
        if (Math.hypot(x - pts[0].x, y - pts[0].y) <= 22) return { drawing: d, handleIdx: -1 };
      }
    }
    return null;
  };

  // ---- Main Render Loop ----
  const render = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    W = Math.max(300, Math.floor(rect.width));
    H = Math.max(380, Math.floor(rect.height));
    if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    plotW = W - PAD.left - PAD.right;
    plotH = H - PAD.top - PAD.bottom;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, W, H);

    computePriceRange();

    // Grid lines (Horizontal + Vertical)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.lineWidth = 1;
    const rows = 6;
    for (let i = 0; i <= rows; i++) {
      const y = PAD.top + (plotH / rows) * i;
      ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + plotW, y); ctx.stroke();
      const pr = priceHi - ((priceHi - priceLo) / rows) * i;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10.5px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(pr), PAD.left + plotW + 6, y + 3.5);
    }

    const vCols = 5;
    const startBar = st.viewEnd - st.viewBars;
    for (let i = 1; i <= vCols; i++) {
      const b = startBar + (st.viewBars / (vCols + 1)) * i;
      const x = xOfBar(b);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath(); ctx.moveTo(x, PAD.top); ctx.lineTo(x, PAD.top + plotH); ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fmtAxisTime(timeOfBar(b)), x, H - 8);
    }

    // Clip to plot area for candles & indicators
    ctx.save();
    ctx.beginPath(); ctx.rect(PAD.left, PAD.top, plotW, plotH); ctx.clip();

    const i0 = Math.max(0, Math.floor(startBar) - 1);
    const i1 = Math.min(candles.length - 1, Math.ceil(st.viewEnd) + 1);
    const barSpacing = plotW / st.viewBars;
    const cw = Math.max(2, Math.min(14, barSpacing * 0.66));

    // Volume histogram
    if (st.indicators.volume) {
      let maxV = 1;
      for (let i = i0; i <= i1; i++) if (candles[i] && candles[i].volume > maxV) maxV = candles[i].volume;
      for (let i = i0; i <= i1; i++) {
        const c = candles[i];
        if (!c) continue;
        const vh = (c.volume / maxV) * (plotH * 0.16);
        ctx.fillStyle = c.close >= c.open ? 'rgba(34, 197, 94, 0.18)' : 'rgba(239, 68, 68, 0.18)';
        ctx.fillRect(xOfBar(i) - cw / 2, PAD.top + plotH - vh, cw, vh);
      }
    }

    // Overlay indicators
    const drawSeries = (arr, color, width = 1.5, dash = []) => {
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = width;
      if (dash.length) ctx.setLineDash(dash);
      ctx.beginPath();
      let started = false;
      for (let i = i0; i <= i1; i++) {
        const v = arr[i];
        if (v == null || !Number.isFinite(v)) continue;
        const x = xOfBar(i), y = yOfPrice(v);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    if (st.indicators.bb) {
      const bb = calcBB(candles);
      drawSeries(bb.upper, 'rgba(59,130,246,0.7)', 1.2);
      drawSeries(bb.mid, 'rgba(234,179,8,0.75)', 1.2, [4, 3]);
      drawSeries(bb.lower, 'rgba(59,130,246,0.7)', 1.2);
    }
    if (st.indicators.ema20) drawSeries(calcEMA(candles, 20), '#eab308', 1.6);
    if (st.indicators.ema50) drawSeries(calcEMA(candles, 50), '#3b82f6', 1.6);
    if (st.indicators.ema200) drawSeries(calcEMA(candles, 200), '#a855f7', 1.8);
    if (st.indicators.vwap) drawSeries(calcVWAPFrom(candles, Math.max(0, candles.length - 120)), '#ec4899', 1.5, [3, 3]);

    // Candles
    for (let i = i0; i <= i1; i++) {
      const c = candles[i];
      if (!c) continue;
      const x = xOfBar(i);
      const up = c.close >= c.open;
      const col = up ? '#22c55e' : '#ef4444';
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, yOfPrice(c.high));
      ctx.lineTo(x, yOfPrice(c.low));
      ctx.stroke();
      const yO = yOfPrice(c.open), yC = yOfPrice(c.close);
      ctx.fillRect(x - cw / 2, Math.min(yO, yC), cw, Math.max(1.5, Math.abs(yC - yO)));
    }
    ctx.restore();

    // User drawings
    if (!st.hideDrawings) {
      for (const d of st.drawings) renderDrawing(ctx, d, d.id === st.selectedId, false);
    }
    if (st.draft) renderDrawing(ctx, st.draft, false, true);
    if (st.measureDraft) renderDrawing(ctx, st.measureDraft, false, true);

    // Axis borders
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD.left + plotW, PAD.top); ctx.lineTo(PAD.left + plotW, PAD.top + plotH);
    ctx.moveTo(PAD.left, PAD.top + plotH); ctx.lineTo(W, PAD.top + plotH);
    ctx.stroke();

    // Live Price Line + Right Price Badge + Countdown Timer
    const last = candles[candles.length - 1];
    if (last) {
      const up = last.close >= last.open;
      const lCol = up ? '#16a34a' : '#dc2626';
      const ly = Math.max(PAD.top + 8, Math.min(PAD.top + plotH - 8, yOfPrice(last.close)));
      ctx.save();
      ctx.strokeStyle = lCol;
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(PAD.left, ly); ctx.lineTo(PAD.left + plotW, ly); ctx.stroke();
      ctx.restore();

      const bx = PAD.left + plotW + 1, bw = PAD.right - 3, bh = 32;
      ctx.fillStyle = lCol;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, ly - 11, bw, bh, 4) : ctx.rect(bx, ly - 11, bw, bh);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10.5px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(formatPrice(last.close), bx + 4, ly + 1);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.fillText(fmtCountdown(), bx + 4, ly + 14);
    }

    // Interactive Crosshair
    if (st.pointer && st.pointer.x >= PAD.left && st.pointer.x <= PAD.left + plotW && st.pointer.y >= PAD.top && st.pointer.y <= PAD.top + plotH) {
      const { x, y } = st.pointer;
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + plotW, y);
      ctx.moveTo(x, PAD.top); ctx.lineTo(x, PAD.top + plotH);
      ctx.stroke();
      ctx.restore();

      drawLabelPill(ctx, PAD.left + plotW + 2, y, formatPrice(priceOfY(y)), '#334155', '#f8fafc');
      drawLabelPill(ctx, x, H - 12, fmtAxisTime(timeOfBar(barOfX(x))), '#334155', '#f8fafc', 'center');
    }
  };

  // ---- UI Sync Helpers ----
  const statusPill = document.getElementById('ca-status-pill');
  const statusText = document.getElementById('ca-status-text');
  const finishPolyBtn = document.getElementById('ca-finish-poly');
  const selBar = document.getElementById('ca-sel-bar');

  const syncUI = () => {
    document.querySelectorAll('[data-ca-quick]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.caQuick === st.tool);
    });
    const info = TOOL_MAP.get(st.tool);
    if (st.tool !== 'cursor' && info) {
      statusPill.classList.remove('hidden');
      const needed = info.pts ? ` (${st.draft ? st.draft.pts.length - 1 : 0}/${info.pts} pts)` : '';
      statusText.textContent = `${info.label}${needed}`;
      finishPolyBtn.style.display = (info.mode === 'poly' && st.draft && st.draft.pts.length >= 2) ? 'inline-block' : 'none';
    } else {
      statusPill.classList.add('hidden');
    }
    if (st.selectedId && !st.lockAll) selBar.classList.remove('hidden');
    else selBar.classList.add('hidden');
  };

  const setTool = (id) => {
    const info = TOOL_MAP.get(id);
    if (!info) return;
    if (info.mode === 'toggle') {
      if (id === 'keep_drawing') st.keepDrawing = !st.keepDrawing;
      if (id === 'hide_drawings') st.hideDrawings = !st.hideDrawings;
      if (id === 'lock_all') { st.lockAll = !st.lockAll; if (st.lockAll) st.selectedId = null; }
      if (id === 'magnet') st.magnet = !st.magnet;
      if (typeof showToast === 'function') showToast(info.label, 'Toggled');
      syncUI(); render(); return;
    }
    if (info.mode === 'action') {
      if (id === 'remove_all') {
        if (st.drawings.length) { pushUndo(); st.drawings = []; st.selectedId = null; saveDrawings(true); }
      } else if (id === 'zoom_in') {
        st.viewBars = Math.max(15, st.viewBars * 0.78);
      } else if (id === 'zoom_out') {
        st.viewBars = Math.min(260, st.viewBars * 1.28);
      }
      syncUI(); render(); return;
    }
    st.tool = id;
    st.draft = null;
    st.measureDraft = null;
    if (id !== 'cursor') st.selectedId = null;
    syncUI();
    render();
  };

  const finishDrawing = (d) => {
    pushUndo();
    st.drawings.push(d);
    st.selectedId = d.id;
    st.draft = null;
    saveDrawings(true);
    if (!st.keepDrawing) st.tool = 'cursor';
    syncUI();
    render();
  };

  // ---- Pointer / Touch Interactions ----
  const getLocalPos = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
    const clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  let pinchStartDist = null;
  let pinchStartBars = null;

  const onPointerDown = (ev) => {
    if (ev.touches && ev.touches.length === 2) {
      pinchStartDist = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
      pinchStartBars = st.viewBars;
      return;
    }
    const { x, y } = getLocalPos(ev);
    st.pointer = { x, y };

    // Right Price Axis vertical drag
    if (x > PAD.left + plotW) {
      st.dragMode = 'yscale';
      st.dragInfo = { startY: y, startZoom: st.yZoom };
      return;
    }

    const pt = snapPoint(x, y);
    const info = TOOL_MAP.get(st.tool);

    if (st.tool === 'eraser') {
      const hit = hitTestDrawing(x, y);
      if (hit && !st.lockAll) {
        pushUndo();
        st.drawings = st.drawings.filter(d => d.id !== hit.drawing.id);
        if (st.selectedId === hit.drawing.id) st.selectedId = null;
        saveDrawings(true);
        syncUI(); render();
      }
      return;
    }

    if (st.tool === 'cursor') {
      const hit = hitTestDrawing(x, y);
      if (hit) {
        st.selectedId = hit.drawing.id;
        if (!st.lockAll) {
          pushUndo();
          st.dragMode = hit.handleIdx >= 0 ? 'handle' : 'move';
          st.dragInfo = {
            drawing: hit.drawing,
            handleIdx: hit.handleIdx,
            startBar: pt.barIdx,
            startPrice: pt.price,
            origPts: hit.drawing.pts.map(p => ({ ...p }))
          };
        }
        syncUI(); render(); return;
      }
      st.selectedId = null;
      st.dragMode = 'pan';
      st.dragInfo = { startX: x, startY: y, startEnd: st.viewEnd, startYPan: st.yPan };
      syncUI(); render(); return;
    }

    if (info && info.mode === 'measure') {
      if (!st.measureDraft) {
        st.measureDraft = { id: 'm', type: 'measure', pts: [pt, { ...pt }] };
      } else {
        st.measureDraft = null;
        st.tool = 'cursor';
      }
      syncUI(); render(); return;
    }

    if (info && info.mode === 'freehand') {
      st.draft = { id: `d_${Date.now()}`, type: st.tool, color: info.color, pts: [pt] };
      st.dragMode = 'freehand';
      render(); return;
    }

    if (info && info.mode === 'poly') {
      if (!st.draft) {
        st.draft = { id: `d_${Date.now()}`, type: st.tool, color: info.color, pts: [pt, { ...pt }] };
      } else {
        st.draft.pts[st.draft.pts.length - 1] = pt;
        st.draft.pts.push({ ...pt });
      }
      syncUI(); render(); return;
    }

    // 1-point, 2-point, 3-point, multi-point tools
    if (info && info.pts >= 1) {
      if (info.pts === 1) {
        let text = '';
        if (info.prompt) {
          const val = window.prompt(`Enter ${info.label}:`, info.label);
          if (val === null) { st.tool = 'cursor'; syncUI(); return; }
          text = val;
        }
        if (st.tool === 'long_pos' || st.tool === 'short_pos') {
          const isLong = st.tool === 'long_pos';
          const spanP = (priceHi - priceLo) * 0.14;
          const entry = pt.price;
          const sl = isLong ? entry - spanP * 0.6 : entry + spanP * 0.6;
          const tp = isLong ? entry + spanP * 1.4 : entry - spanP * 1.4;
          const rightB = pt.barIdx + Math.max(8, Math.round(st.viewBars * 0.18));
          finishDrawing({
            id: `d_${Date.now()}`, type: st.tool, color: info.color,
            pts: [{ barIdx: pt.barIdx, price: entry }, { barIdx: rightB, price: tp }, { barIdx: rightB, price: sl }]
          });
          return;
        }
        finishDrawing({ id: `d_${Date.now()}`, type: st.tool, color: info.color, text, pts: [pt] });
        return;
      }

      if (!st.draft) {
        st.draft = { id: `d_${Date.now()}`, type: st.tool, color: info.color, pts: [pt, { ...pt }] };
      } else {
        st.draft.pts[st.draft.pts.length - 1] = pt;
        if (st.draft.pts.length >= info.pts) {
          if (info.prompt) {
            const val = window.prompt(`Enter ${info.label}:`, info.label);
            st.draft.text = val || info.label;
          }
          finishDrawing(st.draft);
          return;
        }
        st.draft.pts.push({ ...pt });
      }
      syncUI(); render();
    }
  };

  const onPointerMove = (ev) => {
    if (ev.touches && ev.touches.length === 2 && pinchStartDist) {
      ev.preventDefault();
      const d = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
      st.viewBars = Math.max(15, Math.min(260, pinchStartBars * (pinchStartDist / Math.max(10, d))));
      render(); return;
    }
    const { x, y } = getLocalPos(ev);
    st.pointer = { x, y };
    updateOHLC(barOfX(x));

    if (st.dragMode === 'pan' && st.dragInfo) {
      const dx = x - st.dragInfo.startX;
      const dy = y - st.dragInfo.startY;
      st.viewEnd = st.dragInfo.startEnd - (dx / plotW) * st.viewBars;
      st.yPan = st.dragInfo.startYPan + (dy / plotH) * (priceHi - priceLo);
      render(); return;
    }
    if (st.dragMode === 'yscale' && st.dragInfo) {
      const dy = y - st.dragInfo.startY;
      st.yZoom = Math.max(0.3, Math.min(4.0, st.dragInfo.startZoom * Math.exp(-dy / 160)));
      render(); return;
    }
    if (st.dragMode === 'handle' && st.dragInfo) {
      const pt = snapPoint(x, y);
      st.dragInfo.drawing.pts[st.dragInfo.handleIdx] = pt;
      render(); return;
    }
    if (st.dragMode === 'move' && st.dragInfo) {
      const pt = snapPoint(x, y);
      const db = pt.barIdx - st.dragInfo.startBar;
      const dp = pt.price - st.dragInfo.startPrice;
      st.dragInfo.drawing.pts = st.dragInfo.origPts.map(p => ({ barIdx: p.barIdx + db, price: p.price + dp }));
      render(); return;
    }
    if (st.dragMode === 'freehand' && st.draft) {
      const pt = { barIdx: barOfX(x), price: priceOfY(y) };
      st.draft.pts.push(pt);
      render(); return;
    }
    if (st.draft) {
      st.draft.pts[st.draft.pts.length - 1] = snapPoint(x, y);
      render(); return;
    }
    if (st.measureDraft) {
      st.measureDraft.pts[1] = snapPoint(x, y);
      render(); return;
    }
    render();
  };

  const onPointerUp = () => {
    pinchStartDist = null;
    if (st.dragMode === 'freehand' && st.draft) {
      st.dragMode = null;
      if (st.draft.pts.length >= 2) finishDrawing(st.draft);
      else st.draft = null;
      return;
    }
    if (st.dragMode === 'handle' || st.dragMode === 'move') saveDrawings(true);
    st.dragMode = null;
    st.dragInfo = null;
  };

  const onWheel = (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 1.12 : 0.89;
    st.viewBars = Math.max(15, Math.min(260, st.viewBars * factor));
    render();
  };

  const onDblClick = () => {
    if (st.draft && TOOL_MAP.get(st.tool)?.mode === 'poly' && st.draft.pts.length >= 3) {
      st.draft.pts.pop();
      finishDrawing(st.draft);
    }
  };

  canvas.addEventListener('mousedown', onPointerDown);
  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('mouseup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('touchstart', onPointerDown, { passive: false });
  canvas.addEventListener('touchmove', onPointerMove, { passive: false });
  canvas.addEventListener('touchend', onPointerUp);

  // ---- Sheet (Tools Drawer, Indicators, Layers) ----
  const backdrop = document.getElementById('ca-sheet-backdrop');
  const sheetTitle = document.getElementById('ca-sheet-title');
  const sheetBody = document.getElementById('ca-sheet-body');
  const closeSheet = () => backdrop.classList.add('hidden');
  document.getElementById('ca-sheet-close')?.addEventListener('click', closeSheet);
  backdrop?.addEventListener('click', (e) => { if (e.target === backdrop) closeSheet(); });

  const openToolsSheet = () => {
    sheetTitle.textContent = 'Chart Analysis: all drawing tools';
    sheetBody.innerHTML = CA_TOOL_CATEGORIES.map(cat => `
      <div class="ca-cat-head"><span class="ca-cat-pill" style="background:${cat.color}"></span><span>${escapeHtml(cat.title)}</span></div>
      <div class="ca-tools-grid">
        ${cat.items.map(it => {
          const active = st.tool === it.id
            || (it.id === 'keep_drawing' && st.keepDrawing)
            || (it.id === 'hide_drawings' && st.hideDrawings)
            || (it.id === 'lock_all' && st.lockAll)
            || (it.id === 'magnet' && st.magnet);
          return `<button type="button" class="ca-drawer-tool ${active ? 'active' : ''}" data-pick-tool="${it.id}">${toolIconSvg(it.id)}<span>${escapeHtml(it.label)}</span></button>`;
        }).join('')}
      </div>
    `).join('');
    sheetBody.querySelectorAll('[data-pick-tool]').forEach(b => b.addEventListener('click', () => {
      setTool(b.dataset.pickTool);
      closeSheet();
    }));
    backdrop.classList.remove('hidden');
  };

  const openIndSheet = () => {
    sheetTitle.textContent = 'Chart Indicators';
    const list = [
      { id: 'volume', label: 'Volume Histogram' },
      { id: 'ema20', label: 'EMA 20 (Yellow)' },
      { id: 'ema50', label: 'EMA 50 (Blue)' },
      { id: 'ema200', label: 'EMA 200 (Purple)' },
      { id: 'bb', label: 'Bollinger Bands (20, 2)' },
      { id: 'vwap', label: 'Session VWAP (Pink)' }
    ];
    sheetBody.innerHTML = `<div class="ca-list">${list.map(x => `
      <div class="ca-list-row">
        <span>${escapeHtml(x.label)}</span>
        <button type="button" class="ca-toggle-btn ${st.indicators[x.id] ? 'on' : ''}" data-ind-toggle="${x.id}">${st.indicators[x.id] ? 'ON' : 'OFF'}</button>
      </div>
    `).join('')}</div>`;
    sheetBody.querySelectorAll('[data-ind-toggle]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.indToggle;
      st.indicators[id] = !st.indicators[id];
      try { localStorage.setItem(indKey, JSON.stringify(st.indicators)); } catch (_) {}
      openIndSheet();
      render();
    }));
    backdrop.classList.remove('hidden');
  };

  const openLayersSheet = () => {
    sheetTitle.textContent = `Drawing Layers (${st.drawings.length})`;
    if (!st.drawings.length) {
      sheetBody.innerHTML = '<div style="padding:18px;text-align:center;color:#94a3b8;font-size:13px;">No drawings on this chart yet. Pick any tool from Tools to draw.</div>';
    } else {
      sheetBody.innerHTML = `<div class="ca-list">${st.drawings.slice().reverse().map(d => {
        const name = TOOL_MAP.get(d.type)?.label || d.type;
        return `<div class="ca-list-row">
          <span style="display:flex;align-items:center;gap:8px;"><span style="width:10px;height:10px;border-radius:50%;background:${d.color || '#3b82f6'}"></span><b>${escapeHtml(name)}</b>${d.text ? ` · ${escapeHtml(d.text)}` : ''}</span>
          <button type="button" class="ca-toggle-btn danger" data-del-draw="${escapeHtml(d.id)}">Delete</button>
        </div>`;
      }).join('')}</div>`;
      sheetBody.querySelectorAll('[data-del-draw]').forEach(b => b.addEventListener('click', () => {
        pushUndo();
        st.drawings = st.drawings.filter(d => d.id !== b.dataset.delDraw);
        if (st.selectedId === b.dataset.delDraw) st.selectedId = null;
        saveDrawings(true);
        openLayersSheet(); syncUI(); render();
      }));
    }
    backdrop.classList.remove('hidden');
  };

  // ---- Wire Buttons ----
  document.querySelectorAll('[data-ca-quick]').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.caQuick;
    if (id === 'more') openToolsSheet();
    else setTool(id);
  }));
  document.getElementById('ca-btn-tools')?.addEventListener('click', openToolsSheet);
  document.getElementById('ca-btn-ind')?.addEventListener('click', openIndSheet);
  document.getElementById('ca-btn-layers')?.addEventListener('click', openLayersSheet);
  document.getElementById('ca-btn-save')?.addEventListener('click', () => saveDrawings(false));
  document.getElementById('ca-btn-undo')?.addEventListener('click', () => {
    if (!st.undoStack.length) return;
    st.drawings = JSON.parse(st.undoStack.pop());
    st.selectedId = null;
    saveDrawings(true);
    syncUI(); render();
  });
  document.getElementById('ca-cancel-draw')?.addEventListener('click', () => {
    st.draft = null; st.measureDraft = null; st.tool = 'cursor'; syncUI(); render();
  });
  finishPolyBtn?.addEventListener('click', () => {
    if (st.draft && st.draft.pts.length >= 2) {
      if (st.draft.pts.length > 2) st.draft.pts.pop();
      finishDrawing(st.draft);
    }
  });
  document.querySelectorAll('[data-ca-color]').forEach(b => b.addEventListener('click', () => {
    const d = st.drawings.find(x => x.id === st.selectedId);
    if (d) { pushUndo(); d.color = b.dataset.caColor; saveDrawings(true); render(); }
  }));
  document.getElementById('ca-sel-del')?.addEventListener('click', () => {
    if (!st.selectedId) return;
    pushUndo();
    st.drawings = st.drawings.filter(x => x.id !== st.selectedId);
    st.selectedId = null;
    saveDrawings(true);
    syncUI(); render();
  });
  document.getElementById('ca-sel-clone')?.addEventListener('click', () => {
    const d = st.drawings.find(x => x.id === st.selectedId);
    if (!d) return;
    pushUndo();
    const copy = { ...d, id: `d_${Date.now()}`, pts: d.pts.map(p => ({ barIdx: p.barIdx + 2, price: p.price })) };
    st.drawings.push(copy);
    st.selectedId = copy.id;
    saveDrawings(true);
    syncUI(); render();
  });

  // ---- Live Binance WebSocket Kline Stream (updates forming candle in real-time!) ----
  const livePill = document.getElementById('ca-live-pill');
  const liveText = document.getElementById('ca-live-text');
  const stopLiveWs = connectLiveKlineStream(pair, tf, (k) => {
    if (!candles.length) return;
    const last = candles[candles.length - 1];
    if (k.time === last.time) {
      last.high = Math.max(last.high, k.high);
      last.low = Math.min(last.low, k.low);
      last.close = k.close;
      last.volume = k.volume;
      last.closeTime = k.closeTime;
    } else if (k.time > last.time) {
      candles.push({ ...k });
      if (candles.length > 500) candles.shift();
      else st.viewEnd += 1;
    }
    if (!st.pointer) updateOHLC(candles.length - 1);
    render();
  }, (connected) => {
    st.wsLive = connected;
    if (livePill && liveText) {
      livePill.classList.toggle('offline', !connected);
      liveText.textContent = connected ? 'Live' : 'Reconnecting';
    }
  });

  // 1-second timer for live candle countdown
  const tickTimer = setInterval(render, 1000);
  const onResize = () => render();
  window.addEventListener('resize', onResize);

  updateOHLC(candles.length - 1);
  syncUI();
  requestAnimationFrame(render);

  activeCleanup = () => {
    stopLiveWs();
    clearInterval(tickTimer);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', onPointerUp);
  };
}
