// TradingView-style Manual Chart Analysis Engine (CryptoAnlais Pro)
// Full live candlestick chart + right price axis + countdown timer + bottom time axis + 97 working drawing tools.
import { onBack } from './fullscreen.js';
import { AHEAD, drawLook, endsFor, ideaFor, ideaOn } from './ideaview.js';
import { headerButtons } from './levelsview.js';
import { coinBarHtml, pageHeaderHtml } from './ui.js';
import { axisPrice, formatPrice, formatPct, escapeHtml } from './coins.js';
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
    id: 'fib', title: 'Gann and Fibonacci (18)', color: '#f59e0b',
    items: [
      { id: 'fib_retest', label: 'Fib retest + Golden pocket', pts: 2, color: '#f59e0b' },
      { id: 'golden_pocket', label: 'Golden pocket zone', pts: 2, color: '#fbbf24' },
      { id: 'auto_fib', label: 'Auto Fib (last swing)', mode: 'action' },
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
    case 'fib_retest': case 'golden_pocket': case 'auto_fib': return `<svg viewBox="0 0 24 24" ${s}><line x1="4" y1="5" x2="20" y2="5"/><rect x="4" y="10" width="16" height="4" fill="rgba(245,158,11,0.35)" stroke="#f59e0b"/><line x1="4" y1="19" x2="20" y2="19"/><path d="M9 17l3-3 3 3" /></svg>`;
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

const LEFT_BAR_TOOLS = ['cursor', 'trendline', 'hline', 'fib_retest', 'fib_retracement', 'long_pos', 'rectangle', 'brush', 'text', 'more'];

// Full screen is kept at module level so it survives a timeframe / coin re-render
let caFs = false, fsDone = null, fsSet = null;      // fsSet: the full screen switch of the page that is open now
export function isChartAnalysisFullscreen() { return caFs; }

const HDR_ICONS = {
  saved: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16l-8-4-8 4z"/></svg>',
  set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>',
  fs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/></svg>'
};

// Render HTML shell for the Chart Analysis page
export function renderChartAnalysisPage({ coin, tf, isLive, isStale }) {

  return `
    <div class="ca-shell${caFs ? ' ca-fs' : ''}" id="ca-shell">
      ${pageHeaderHtml('Chart Analysis')}
      ${coinBarHtml(coin)}

      <div class="ca-tf-bar" role="tablist" aria-label="Chart timeframes">
        ${CA_TIMEFRAMES.map(t => `<button type="button" class="ca-tf-btn ${t === tf ? 'active' : ''}" data-ca-tf="${t}">${t}</button>`).join('')}
      </div>

      <div class="ca-header">
          <button type="button" class="cf-back" id="ca-btn-back">← Back</button>
          <div class="ca-live-pill ${isLive ? '' : 'offline'}" id="ca-live-pill">
            <span class="ca-live-dot"></span>
            <span id="ca-live-text">${isLive ? 'Live' : 'Offline'}</span>
          </div>
        <div class="ca-header-right">
          <button type="button" class="ca-hdr-btn id-hdr" data-idea aria-pressed="${ideaOn()}" title="Chart Idea" aria-label="Chart Idea on or off">💡<b hidden></b></button>
          ${headerButtons()}
          <button type="button" class="ca-hdr-btn" id="ca-btn-saved" title="Saved analyses (all coins)" aria-label="Saved analyses">${HDR_ICONS.saved}</button>
          <button type="button" class="ca-hdr-btn" id="ca-btn-chartset" title="Chart settings" aria-label="Chart settings">${HDR_ICONS.set}</button>
          <button type="button" class="ca-hdr-btn" id="ca-btn-export" title="Download / share chart image" aria-label="Download or share chart image">${HDR_ICONS.img}</button>
          <button type="button" class="ca-hdr-btn" id="ca-btn-fs" title="Full screen (F)" aria-label="Full screen">${HDR_ICONS.fs}</button>
        </div>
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
          <button type="button" class="ca-sel-btn" id="ca-sel-set" title="Line width, style, text">Style</button>
          <button type="button" class="ca-sel-btn" id="ca-sel-clone" title="Duplicate">Copy</button>
          <button type="button" class="ca-sel-btn danger" id="ca-sel-del" title="Delete">Delete</button>
        </div>
        <div class="ca-status-pill hidden" id="ca-status-pill">
          <span id="ca-status-text"></span>
          <button type="button" id="ca-finish-poly" style="display:none;background:rgba(34,197,94,0.25);color:#86efac;">Done</button>
          <button type="button" id="ca-cancel-draw">Cancel</button>
        </div>
        <button type="button" class="ca-jump-latest hidden" id="ca-jump-latest" title="Back to latest candle">Latest ▸▸</button>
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

export function rotatedCorners([a, b, c]) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  const w = (c.x - b.x) * nx + (c.y - b.y) * ny;
  return [a, b, { x: b.x + nx * w, y: b.y + ny * w }, { x: a.x + nx * w, y: a.y + ny * w }];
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

function calcHeikinAshi(candles) {
  const out = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const close = (c.open + c.high + c.low + c.close) / 4;
    const open = i === 0 ? (c.open + c.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({ open, close, high: Math.max(c.high, open, close), low: Math.min(c.low, open, close) });
  }
  return out;
}

// ---- Active Chart Controller (one instance at a time) ----
let activeCleanup = null;
function runCleanup() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}
// Called when the person leaves the Chart Analysis page: also leaves full screen
export function destroyChartAnalysis() {
  runCleanup();
  if (caFs) {
    caFs = false; fsDone?.(); fsDone = null;
    document.body.classList.remove('ca-fs-lock');
    if (document.fullscreenElement) { try { document.exitFullscreen().catch(() => {}); } catch (_) {} }
  }
}

// Saved-analysis index (all coins): { "BTCUSDT|1H": { pair, tf, count, updated, note, thumb } }
const INDEX_KEY = 'ca_analysis_index_v1';
const DRAW_KEY_RE = /^ca_drawings_([A-Z0-9]{2,20}USDT)_(1m|5m|15m|1H|4H|1D|1W)$/;
function readIndex() {
  try {
    const o = JSON.parse(localStorage.getItem(INDEX_KEY) || 'null');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (_) { return {}; }
}
function writeIndex(o) {
  try { localStorage.setItem(INDEX_KEY, JSON.stringify(o)); return true; } catch (_) { return false; }
}
// Adds analyses saved by older versions (drawings exist but were never indexed)
function syncIndexFromStorage() {
  const idx = readIndex();
  let changed = false;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const m = k && DRAW_KEY_RE.exec(k);
      if (!m) continue;
      const key = `${m[1]}|${m[2]}`;
      let n = 0;
      try { const a = JSON.parse(localStorage.getItem(k) || '[]'); n = Array.isArray(a) ? a.length : 0; } catch (_) { n = 0; }
      if (!n) { if (idx[key]) { delete idx[key]; changed = true; } continue; }
      if (!idx[key]) { idx[key] = { pair: m[1], tf: m[2], count: n, updated: 0, note: '', thumb: '' }; changed = true; }
      else if (idx[key].count !== n) { idx[key].count = n; changed = true; }
    }
  } catch (_) {}
  if (changed) writeIndex(idx);
  return idx;
}

export function mountChartAnalysis({ pair, tf, candles: initialCandles, warmup = [], source = 'Binance', isLive = false, showToast, onOpenAnalysis }) {
  runCleanup();
  const canvas = document.getElementById('ca-canvas');
  const stage = document.getElementById('ca-stage');
  const ohlcEl = document.getElementById('ca-ohlc');
  if (!canvas || !stage) return;

  const storageKey = `ca_drawings_${pair}_${tf}`;
  const indKey = 'ca_chart_indicators';

  const prefKey = 'ca_chart_prefs_v1';
  const loadPrefs = () => {
    try {
      const o = JSON.parse(localStorage.getItem(prefKey) || 'null');
      const type = o && ['candles', 'hollow', 'ha', 'line', 'area'].includes(o.type) ? o.type : 'candles';
      return { type, grid: !(o && o.grid === false) };
    } catch (_) { return { type: 'candles', grid: true }; }
  };
  const loadDrawings = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      // Points saved with a timestamp are placed by time, so they stay on the right candle after a reload
      return arr.filter(d => d && Array.isArray(d.pts) && d.pts.length).map(d => ({
        ...d,
        pts: d.pts.filter(p => p && Number.isFinite(p.price)).map(p => {
          const bi = barOfTime(p.t);
          return { barIdx: bi == null ? p.barIdx : bi, price: p.price };
        })
      })).filter(d => d.pts.length);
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
  const warmEMA = n => calcEMA([...warmup, ...candles], n).slice(warmup.length);      // older candles only feed the EMAs, drawings keep their positions
  const stepMs = TF_MS[tf] || 3600000;

  // Bar index <-> time (exact / fractional) so drawings can be saved by time
  const timeOfBarExact = (b) => {
    const n = candles.length;
    if (!n) return Date.now();
    if (b <= 0) return candles[0].time + b * stepMs;
    if (b >= n - 1) return candles[n - 1].time + (b - (n - 1)) * stepMs;
    const i = Math.floor(b), f = b - i;
    return candles[i].time + f * (candles[i + 1].time - candles[i].time);
  };
  const barOfTime = (t) => {
    const n = candles.length;
    if (!n || !Number.isFinite(t)) return null;
    if (t <= candles[0].time) return (t - candles[0].time) / stepMs;
    if (t >= candles[n - 1].time) return (n - 1) + (t - candles[n - 1].time) / stepMs;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (candles[mid].time <= t) lo = mid; else hi = mid; }
    const span = candles[hi].time - candles[lo].time || stepMs;
    return lo + (t - candles[lo].time) / span;
  };

  // Viewport state: viewStart (float bar index at left edge), viewBars (number of bars visible)
  const st = {
    viewBars: Math.min(85, Math.max(35, Math.floor((candles.length || 80) * 0.45))),
    viewEnd: (candles.length || 60) + (ideaOn() ? AHEAD : 10), // +10 future bars right margin like TradingView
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
    prefs: loadPrefs(),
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

  const serializeDrawings = () => st.drawings.map(d => ({
    ...d,
    pts: d.pts.map(p => ({ barIdx: p.barIdx, price: p.price, t: timeOfBarExact(p.barIdx) }))
  }));

  // Small preview image for the Saved analyses list
  let thumbTimer = null;
  let alive = true;
  const makeThumb = () => {
    if (!canvas.width || !canvas.height) return '';
    try {
      const w = 260, h = Math.max(90, Math.min(200, Math.round(w * canvas.height / canvas.width)));
      const o = document.createElement('canvas');
      o.width = w; o.height = h;
      const c = o.getContext('2d');
      c.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, w, h);
      return o.toDataURL('image/jpeg', 0.55);
    } catch (_) { return ''; }
  };
  const updateThumb = () => {
    if (!alive) return;
    const idx = readIndex();
    const key = `${pair}|${tf}`;
    if (!idx[key]) return;
    const pp = st.pointer, sel = st.selectedId;
    st.pointer = null; st.selectedId = null;
    render();
    const th = makeThumb();
    st.pointer = pp; st.selectedId = sel;
    render();
    if (!th) return;
    idx[key].thumb = th;
    if (!writeIndex(idx)) { idx[key].thumb = ''; writeIndex(idx); }
  };
  const touchIndex = (thumbSoon) => {
    const idx = readIndex();
    const key = `${pair}|${tf}`;
    if (!st.drawings.length) {
      if (idx[key]) { delete idx[key]; writeIndex(idx); }
      return;
    }
    const prev = idx[key] || {};
    idx[key] = { pair, tf, count: st.drawings.length, updated: Date.now(), note: prev.note || '', thumb: prev.thumb || '' };
    if (!writeIndex(idx)) { idx[key].thumb = ''; writeIndex(idx); }
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(updateThumb, thumbSoon ? 60 : 1800);
  };

  const saveDrawings = (silent = false) => {
    try { localStorage.setItem(storageKey, JSON.stringify(serializeDrawings())); } catch (_) {}
    touchIndex(!silent);
    if (!silent && typeof showToast === 'function') showToast('Saved', `${st.drawings.length} drawing(s) saved for ${pair} ${tf}. Open the bookmark icon to see all saved analyses.`);
  };

  // Layout & Coordinate conversions
  let W = 360, H = 480, plotW = 280, plotH = 420;
  let priceLo = 0, priceHi = 100;

  // the 💡 reading: closed candles only, the running one is left out
  let idea = null;
  const readIdea = ideaFor(document.querySelector('.ca-shell'), () => ({ pair, tf, k: isLive ? [...warmup, ...candles].filter(c => c.time + stepMs <= Date.now()) : null }), () => { if (ideaOn() && st.viewEnd >= candles.length - 1) st.viewEnd = Math.max(st.viewEnd, candles.length + AHEAD); render(); }, { button: false, inside: true, photo: () => openExportSheet(), tapOk: () => st.tool === 'cursor' && !st.draft });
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
    if (idea && candles[i1]?.time >= idea.t) { lo = Math.min(lo, ...endsFor(idea)); hi = Math.max(hi, ...endsFor(idea)); }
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
    ohlcEl.innerHTML = `<span><b>${escapeHtml(pair.replace(/USDT$/, '/USDT'))}</b> · ${escapeHtml(tf)} · ${escapeHtml(source.toUpperCase())}</span><span>O <b class="${cls}">${formatPrice(c.open)}</b> H <b class="${cls}">${formatPrice(c.high)}</b> L <b class="${cls}">${formatPrice(c.low)}</b> C <b class="${cls}">${formatPrice(c.close)}</b> <span class="${cls}">(${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)</span></span>`;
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

  // Fib retest helper: where is the golden pocket (0.618-0.65) and has price come back to it?
  const FIB_LEVELS_FULL = [0, 0.236, 0.382, 0.5, 0.618, 0.65, 0.786, 1];
  const fibRetestInfo = (d) => {
    const a = d.pts[0], b = d.pts[1] || d.pts[0];
    const up = b.price > a.price;                 // swing went up, so the retest comes down into the zone
    const diff = a.price - b.price;
    const pa = (r) => b.price + diff * r;
    const zHi = Math.max(pa(0.618), pa(0.65)), zLo = Math.min(pa(0.618), pa(0.65));
    const lvl786 = pa(0.786), origin = a.price;
    const endIdx = Math.max(0, Math.min(candles.length - 1, Math.round(Math.max(a.barIdx, b.barIdx))));
    const events = [];
    let inside = false, invalid = false;
    for (let i = endIdx + 1; i < candles.length; i++) {
      const c = candles[i];
      if (up ? c.close < origin : c.close > origin) { invalid = true; break; }
      const touch = c.low <= zHi && c.high >= zLo;
      if (touch && !inside) events.push({ idx: i });
      inside = touch;
    }
    const last = candles[candles.length - 1];
    let status = 'Waiting';
    if (invalid) status = 'Invalidated';
    else if (events.length) {
      if (up) status = last.close > zHi ? 'Held' : (last.close < lvl786 ? 'Broke 0.786' : 'In zone');
      else status = last.close < zLo ? 'Held' : (last.close > lvl786 ? 'Broke 0.786' : 'In zone');
    }
    let distPct = null;
    if (last && last.close > 0) {
      if (last.close > zHi) distPct = ((last.close - zHi) / last.close) * 100;
      else if (last.close < zLo) distPct = ((zLo - last.close) / last.close) * 100;
      else distPct = 0;
    }
    return { up, zHi, zLo, events, status, invalid, distPct, count: events.length };
  };

  const renderDrawing = (ctx, d, isSelected, isDraft) => {
    if (!d || !Array.isArray(d.pts) || !d.pts.length) return;
    if (d.hidden && !isDraft) return;
    const col = d.color || '#3b82f6';
    const pts = d.pts.map(p => ({ x: xOfBar(p.barIdx), y: yOfPrice(p.price), barIdx: p.barIdx, price: p.price }));
    const p0 = pts[0], p1 = pts[1] || p0, p2 = pts[2] || p1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.left, PAD.top, plotW, plotH);
    ctx.clip();

    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    const baseLw = Number(d.lw) > 0 ? Number(d.lw) : 1.7;
    ctx.lineWidth = isSelected ? baseLw + 0.7 : baseLw;
    if (isDraft) ctx.setLineDash([4, 3]);
    else if (d.dash === 'dashed') ctx.setLineDash([7, 5]);
    else if (d.dash === 'dotted') ctx.setLineDash([2, 4]);

    const t = d.type;

    if (t === 'trendline' || t === 'info_line' || t === 'trend_angle') {
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      if (t === 'info_line' || t === 'trend_angle') {
        const dp = p1.price - p0.price;
        const pct = p0.price ? (dp / p0.price) * 100 : 0;
        const bars = Math.round(p1.barIdx - p0.barIdx);
        const deg = (-Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180 / Math.PI).toFixed(1);
        const txt = t === 'trend_angle' ? `${deg}°` : `${dp >= 0 ? '+' : '-'}${formatPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars} bars`;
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
    } else if (t === 'fib_retest' || t === 'golden_pocket') {
      const full = t === 'fib_retest';
      const priceAt = (r) => p1.price + (p0.price - p1.price) * r;
      const xL = Math.min(p0.x, p1.x), xR = PAD.left + plotW;
      const info = fibRetestInfo(d);
      const yA = yOfPrice(priceAt(0.618)), yB = yOfPrice(priceAt(0.65));
      const zTop = Math.min(yA, yB), zH = Math.max(3, Math.abs(yA - yB));
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.fillRect(xL, zTop, xR - xL, zH);
      ctx.font = '600 10px Inter, sans-serif';
      ctx.textAlign = 'left';
      const levels = full ? FIB_LEVELS_FULL : [0.618, 0.65];
      ctx.setLineDash([]);
      for (const r of levels) {
        const gp = r === 0.618 || r === 0.65;
        const y = yOfPrice(priceAt(r));
        ctx.strokeStyle = gp ? '#f59e0b' : (r === 0.5 ? '#3b82f6' : (r === 0.786 ? '#a855f7' : col + 'aa'));
        ctx.beginPath(); ctx.moveTo(xL, y); ctx.lineTo(xR, y); ctx.stroke();
        ctx.fillStyle = gp ? '#fbbf24' : '#cbd5e1';
        // labels stay on screen (clear of the left tool bar) even when the swing starts off screen
        ctx.fillText(`${r} (${formatPrice(priceAt(r))})`, Math.max(xL, PAD.left + 62) + 4, r === 0.65 ? y + 11 : y - 3);
      }
      ctx.setLineDash([4, 4]); ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      ctx.setLineDash([]);
      info.events.forEach((ev, n) => {
        const c = candles[ev.idx];
        if (!c) return;
        const x = xOfBar(ev.idx);
        const y = yOfPrice(info.up ? c.low : c.high);
        const dir = info.up ? 1 : -1;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(x, y + dir * 4);
        ctx.lineTo(x - 5, y + dir * 13);
        ctx.lineTo(x + 5, y + dir * 13);
        ctx.closePath(); ctx.fill();
        ctx.font = '700 9.5px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`R${n + 1}`, x, y + dir * 24);
      });
      const stCol = info.status === 'Held' ? '#16a34a' : (info.status === 'Invalidated' || info.status === 'Broke 0.786' ? '#dc2626' : (info.status === 'In zone' ? '#d97706' : '#475569'));
      let lbl;
      if (info.status === 'Invalidated') lbl = 'Golden Pocket · Invalidated';
      else if (info.status === 'Waiting') lbl = `Golden Pocket · Waiting${info.distPct != null ? ` · ${info.distPct.toFixed(1)}% away` : ''}`;
      else lbl = `Golden Pocket · retested x${info.count} · ${info.status}`;
      drawLabelPill(ctx, xR - 4, Math.max(PAD.top + 11, zTop - 26), lbl, stCol, '#ffffff', 'right');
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
          const c = candles[i], row = v => Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / step))), a = row(c.low), z = row(c.high);
          for (let j = a; j <= z; j++) vols[j] += (c.volume || 0) * (a === z ? 1 : Math.max(0, Math.min(c.high, lo + (j + 1) * step) - Math.max(c.low, lo + j * step)) / (c.high - c.low));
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
        : `${dp >= 0 ? '+' : '-'}${formatPrice(Math.abs(dp))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars} bars`;
      drawLabelPill(ctx, rx + rw / 2, ry - 12, label, boxCol, '#ffffff', 'center');
    } else if (t === 'rotated_rect') {      // first two points = one side, third = how far the other side lies
      const q = rotatedCorners([p0, p1, p2]);
      ctx.fillStyle = col + '26';
      ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (t === 'rectangle') {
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
    } else if (t === 'double_curve') {      // two bows, first to second and second to third point
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo((p0.x + p1.x) / 2, Math.min(p0.y, p1.y) - 45, p1.x, p1.y);
      ctx.quadraticCurveTo((p1.x + p2.x) / 2, Math.max(p1.y, p2.y) + 45, p2.x, p2.y);
      ctx.stroke();
    } else if (t === 'curve') {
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
      if (d.hidden) continue;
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
      } else if ((d.type === 'fib_retest' || d.type === 'golden_pocket') && pts.length >= 2) {
        if (x >= Math.min(pts[0].x, pts[1].x) - 6) {
          const rs = d.type === 'fib_retest' ? FIB_LEVELS_FULL : [0.618, 0.65];
          for (const r of rs) {
            const yy = yOfPrice(d.pts[1].price + (d.pts[0].price - d.pts[1].price) * r);
            if (Math.abs(y - yy) <= 8) return { drawing: d, handleIdx: -1 };
          }
        }
        if (distToSeg(x, y, pts[0].x, pts[0].y, pts[1].x, pts[1].y) <= 9) return { drawing: d, handleIdx: -1 };
      } else if (d.type === 'rotated_rect' && pts.length >= 3) {
        const q = rotatedCorners(pts);
        const side = q.map((p, k) => { const n = q[(k + 1) % 4]; return (n.x - p.x) * (y - p.y) - (n.y - p.y) * (x - p.x); });
        if (side.every(v => v >= 0) || side.every(v => v <= 0) || q.some((p, k) => distToSeg(x, y, p.x, p.y, q[(k + 1) % 4].x, q[(k + 1) % 4].y) <= 9)) return { drawing: d, handleIdx: -1 };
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

  const jumpBtn = document.getElementById('ca-jump-latest');

  // ---- Main Render Loop ----
  const render = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    W = Math.max(280, Math.floor(rect.width));
    H = Math.max(200, Math.floor(rect.height));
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

    idea = readIdea();
    computePriceRange();

    // Grid lines (Horizontal + Vertical)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.lineWidth = 1;
    const rows = 6;
    for (let i = 0; i <= rows; i++) {
      const y = PAD.top + (plotH / rows) * i;
      if (st.prefs.grid) { ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + plotW, y); ctx.stroke(); }
      const pr = priceHi - ((priceHi - priceLo) / rows) * i;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10.5px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(axisPrice(pr), PAD.left + plotW + 6, y + 3.5);
    }

    const vCols = 5;
    const startBar = st.viewEnd - st.viewBars;
    for (let i = 1; i <= vCols; i++) {
      const b = startBar + (st.viewBars / (vCols + 1)) * i;
      const x = xOfBar(b);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      if (st.prefs.grid) { ctx.beginPath(); ctx.moveTo(x, PAD.top); ctx.lineTo(x, PAD.top + plotH); ctx.stroke(); }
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
    if (st.indicators.ema20) drawSeries(warmEMA(20), '#eab308', 1.6);
    if (st.indicators.ema50) drawSeries(warmEMA(50), '#3b82f6', 1.6);
    if (st.indicators.ema200) drawSeries(warmEMA(200), '#a855f7', 1.8);
    if (st.indicators.vwap) drawSeries(calcVWAPFrom(candles, Math.max(0, candles.length - 120)), '#ec4899', 1.5, [3, 3]);

    // Price series (candles / hollow / Heikin Ashi / line / area)
    const ctype = st.prefs.type;
    if (ctype === 'line' || ctype === 'area') {
      ctx.beginPath();
      let started = false, firstX = 0, lastX = 0;
      for (let i = i0; i <= i1; i++) {
        const c = candles[i];
        if (!c) continue;
        const x = xOfBar(i), y = yOfPrice(c.close);
        if (!started) { ctx.moveTo(x, y); firstX = x; started = true; } else ctx.lineTo(x, y);
        lastX = x;
      }
      if (started) {
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
        if (ctype === 'area') {
          ctx.lineTo(lastX, PAD.top + plotH); ctx.lineTo(firstX, PAD.top + plotH); ctx.closePath();
          const g = ctx.createLinearGradient(0, PAD.top, 0, PAD.top + plotH);
          g.addColorStop(0, 'rgba(56,189,248,0.32)'); g.addColorStop(1, 'rgba(56,189,248,0.02)');
          ctx.fillStyle = g; ctx.fill();
        }
      }
    } else {
      const ha = ctype === 'ha' ? calcHeikinAshi(candles) : null;
      for (let i = i0; i <= i1; i++) {
        const raw = candles[i];
        if (!raw) continue;
        const c = ha ? ha[i] : raw;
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
        const top = Math.min(yO, yC), bh = Math.max(1.5, Math.abs(yC - yO));
        if (ctype === 'hollow' && up) {
          ctx.strokeRect(x - cw / 2 + 0.5, top, Math.max(1, cw - 1), bh);
        } else {
          ctx.fillRect(x - cw / 2, top, cw, bh);
        }
      }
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
      ctx.fillText(axisPrice(last.close), bx + 4, ly + 1);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '600 9.5px Inter, sans-serif';
      ctx.fillText(fmtCountdown(), bx + 4, ly + 14);
    }

    if (idea) {
      const at = candles.findLastIndex(c => c.time === idea.t);
      if (at >= 0 && xOfBar(at) < PAD.left + plotW) drawLook(ctx, idea, { X: i => xOfBar(at + i), Y: yOfPrice, left: PAD.left, right: PAD.left + plotW, top: PAD.top, bottom: PAD.top + plotH, axis: PAD.right, keep: [yOfPrice(last.close), yOfPrice(last.close) + 16], dark: true, nameX: 56 });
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

      drawLabelPill(ctx, PAD.left + plotW + 2, y, axisPrice(priceOfY(y)), '#334155', '#f8fafc');
      drawLabelPill(ctx, x, H - 12, fmtAxisTime(timeOfBar(barOfX(x))), '#334155', '#f8fafc', 'center');
    }

    // "Latest" button when the chart is scrolled away from the newest candle
    if (jumpBtn) jumpBtn.classList.toggle('hidden', st.viewEnd >= candles.length + 2 && Math.abs(st.yPan) < 1e-9 && st.yZoom === 1);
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

  // Auto Fib: finds the last swing (fractal high / low) and draws Fib retest + Golden pocket on it
  const findLastSwing = (k) => {
    const n = candles.length;
    let hi = -1, lo = -1;
    for (let i = n - 1 - k; i >= k && (hi < 0 || lo < 0); i--) {
      const c = candles[i];
      let isH = true, isL = true;
      for (let j = i - k; j <= i + k; j++) {
        if (j === i) continue;
        if (candles[j].high >= c.high) isH = false;
        if (candles[j].low <= c.low) isL = false;
        if (!isH && !isL) break;
      }
      if (isH && hi < 0) hi = i;
      if (isL && lo < 0) lo = i;
    }
    if (hi < 0 || lo < 0) return null;
    const a = hi < lo ? { barIdx: hi, price: candles[hi].high } : { barIdx: lo, price: candles[lo].low };
    const b = hi < lo ? { barIdx: lo, price: candles[lo].low } : { barIdx: hi, price: candles[hi].high };
    const range = Math.abs(a.price - b.price) / Math.max(1e-12, Math.min(a.price, b.price)) * 100;
    return { a, b, range };
  };
  const autoFib = () => {
    if (candles.length < 40) { if (typeof showToast === 'function') showToast('Auto Fib', 'Not enough candles on this chart yet.'); return; }
    let found = null;
    for (const k of [5, 8, 12, 20]) {
      const sw = findLastSwing(k);
      if (sw) { found = sw; if (sw.range >= 1) break; }
    }
    if (!found) { if (typeof showToast === 'function') showToast('Auto Fib', 'No clear swing found. Draw it by hand with the Fib retest tool.'); return; }
    pushUndo();
    const d = { id: `d_${Date.now()}`, type: 'fib_retest', color: '#f59e0b', pts: [found.a, found.b] };
    st.drawings.push(d);
    st.selectedId = d.id;
    st.tool = 'cursor';
    saveDrawings(true);
    syncUI(); render();
    if (typeof showToast === 'function') showToast('Auto Fib', `Last swing ${found.b.price > found.a.price ? 'up' : 'down'} (${found.range.toFixed(1)}%) drawn. Drag the dots to adjust.`);
  };

  const undoLast = () => {
    if (!st.undoStack.length) return;
    st.drawings = JSON.parse(st.undoStack.pop());
    st.selectedId = null;
    saveDrawings(true);
    syncUI(); render();
  };
  const deleteSelected = () => {
    if (!st.selectedId) return;
    const d = st.drawings.find(x => x.id === st.selectedId);
    if (d && d.locked) { if (typeof showToast === 'function') showToast('Locked', 'Unlock it first (Style button or Layers).'); return; }
    pushUndo();
    st.drawings = st.drawings.filter(x => x.id !== st.selectedId);
    st.selectedId = null;
    saveDrawings(true);
    syncUI(); render();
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
        const keep = st.drawings.filter(d => d.locked);   // locked drawings stay
        if (st.drawings.length > keep.length) { pushUndo(); st.drawings = keep; st.selectedId = null; saveDrawings(true); }
      } else if (id === 'auto_fib') {
        autoFib();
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
      if (hit && !st.lockAll && !hit.drawing.locked) {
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
        if (!st.lockAll && !hit.drawing.locked) {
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
    if ((st.dragMode === 'handle' || st.dragMode === 'move') && st.dragInfo) {
      const { drawing, origPts } = st.dragInfo;
      const moved = drawing.pts.some((p, i) => p.barIdx !== origPts[i].barIdx || p.price !== origPts[i].price);
      if (moved) saveDrawings(true);
      else st.undoStack.pop();   // only selected, nothing changed: Undo must not need an extra press
    }
    st.dragMode = null;
    st.dragInfo = null;
  };

  const onWheel = (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 1.12 : 0.89;
    st.viewBars = Math.max(15, Math.min(260, st.viewBars * factor));
    render();
  };

  const onDblClick = (ev) => {
    const lp = getLocalPos(ev);
    if (lp.x > PAD.left + plotW) { st.yZoom = 1; st.yPan = 0; render(); return; }   // double tap price axis = reset scale
    if (st.draft && TOOL_MAP.get(st.tool)?.mode === 'poly' && st.draft.pts.length >= 3) {
      const pts = st.draft.pts; pts.pop();
      const [a, b] = pts.slice(-2);      // the second click of the double click put the same point there again
      if (pts.length > 2 && Math.hypot(xOfBar(a.barIdx) - xOfBar(b.barIdx), yOfPrice(a.price) - yOfPrice(b.price)) < 8) pts.pop();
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
      { id: 'vwap', label: 'VWAP, last 120 candles (Pink)' }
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
        const id = escapeHtml(d.id);
        return `<div class="ca-list-row">
          <span style="display:flex;align-items:center;gap:8px;min-width:0;"><span style="flex:0 0 10px;width:10px;height:10px;border-radius:50%;background:${escapeHtml(d.color || '#3b82f6')}"></span><b>${escapeHtml(name)}</b>${d.text ? ` · ${escapeHtml(d.text)}` : ''}</span>
          <span class="ca-row-actions">
            <button type="button" class="ca-toggle-btn ${d.hidden ? '' : 'on'}" data-hide-draw="${id}">${d.hidden ? 'Hidden' : 'Shown'}</button>
            <button type="button" class="ca-toggle-btn ${d.locked ? 'on' : ''}" data-lock-draw="${id}">${d.locked ? 'Locked' : 'Lock'}</button>
            <button type="button" class="ca-toggle-btn danger" data-del-draw="${id}">Delete</button>
          </span>
        </div>`;
      }).join('')}</div>`;
      sheetBody.querySelectorAll('[data-hide-draw]').forEach(b => b.addEventListener('click', () => {
        const d = st.drawings.find(x => x.id === b.dataset.hideDraw);
        if (!d) return;
        d.hidden = !d.hidden;
        if (d.hidden && st.selectedId === d.id) st.selectedId = null;
        saveDrawings(true); openLayersSheet(); syncUI(); render();
      }));
      sheetBody.querySelectorAll('[data-lock-draw]').forEach(b => b.addEventListener('click', () => {
        const d = st.drawings.find(x => x.id === b.dataset.lockDraw);
        if (!d) return;
        d.locked = !d.locked;
        saveDrawings(true); openLayersSheet(); render();
      }));
      sheetBody.querySelectorAll('[data-del-draw]').forEach(b => b.addEventListener('click', () => {
        const d = st.drawings.find(x => x.id === b.dataset.delDraw);
        if (d && d.locked) { if (typeof showToast === 'function') showToast('Locked', 'Unlock it first.'); return; }
        pushUndo();
        st.drawings = st.drawings.filter(x => x.id !== b.dataset.delDraw);
        if (st.selectedId === b.dataset.delDraw) st.selectedId = null;
        saveDrawings(true);
        openLayersSheet(); syncUI(); render();
      }));
    }
    backdrop.classList.remove('hidden');
  };

  // ---- Style sheet for the selected drawing (width, line style, text, lock) ----
  const openStyleSheet = () => {
    const d = st.drawings.find(x => x.id === st.selectedId);
    if (!d) return;
    const name = TOOL_MAP.get(d.type)?.label || d.type;
    sheetTitle.textContent = `Style: ${name}`;
    const lw = Number(d.lw) > 0 ? Number(d.lw) : 1.7;
    const dash = d.dash || 'solid';
    const hasText = d.text !== undefined || !!TOOL_MAP.get(d.type)?.prompt;
    sheetBody.innerHTML = `<div class="ca-list">
      <div class="ca-list-row"><span>Line width</span><span class="ca-row-actions">${[1, 2, 3, 4].map(w => `<button type="button" class="ca-toggle-btn ${Math.round(lw) === w ? 'on' : ''}" data-st-lw="${w}">${w}</button>`).join('')}</span></div>
      <div class="ca-list-row"><span>Line style</span><span class="ca-row-actions">${['solid', 'dashed', 'dotted'].map(x => `<button type="button" class="ca-toggle-btn ${dash === x ? 'on' : ''}" data-st-dash="${x}">${x}</button>`).join('')}</span></div>
      ${hasText ? `<div class="ca-list-row"><span>Text: ${escapeHtml(d.text || '(none)')}</span><button type="button" class="ca-toggle-btn" id="ca-st-text">Edit</button></div>` : ''}
      <div class="ca-list-row"><span>Lock this drawing</span><button type="button" class="ca-toggle-btn ${d.locked ? 'on' : ''}" id="ca-st-lock">${d.locked ? 'Locked' : 'Unlocked'}</button></div>
      <div style="font-size:11.5px;color:#94a3b8;padding:2px 4px;">Width and style apply to line based tools. Fib levels keep their own colours.</div>
    </div>`;
    sheetBody.querySelectorAll('[data-st-lw]').forEach(b => b.addEventListener('click', () => {
      pushUndo(); d.lw = Number(b.dataset.stLw); saveDrawings(true); openStyleSheet(); render();
    }));
    sheetBody.querySelectorAll('[data-st-dash]').forEach(b => b.addEventListener('click', () => {
      pushUndo(); d.dash = b.dataset.stDash; saveDrawings(true); openStyleSheet(); render();
    }));
    document.getElementById('ca-st-text')?.addEventListener('click', () => {
      const v = window.prompt('Text:', d.text || '');
      if (v === null) return;
      pushUndo(); d.text = v.slice(0, 200); saveDrawings(true); openStyleSheet(); render();
    });
    document.getElementById('ca-st-lock')?.addEventListener('click', () => {
      d.locked = !d.locked; saveDrawings(true); openStyleSheet(); render();
    });
    backdrop.classList.remove('hidden');
  };

  // ---- Chart settings (chart type, grid, shortcuts) ----
  const savePrefs = () => { try { localStorage.setItem(prefKey, JSON.stringify(st.prefs)); } catch (_) {} };
  const openChartSettingsSheet = () => {
    sheetTitle.textContent = 'Chart settings';
    const types = [['candles', 'Candles'], ['hollow', 'Hollow'], ['ha', 'Heikin Ashi'], ['line', 'Line'], ['area', 'Area']];
    sheetBody.innerHTML = `<div class="ca-list">
      <div class="ca-cat-head"><span class="ca-cat-pill" style="background:#3b82f6"></span><span>Chart type</span></div>
      <div class="ca-chip-row">${types.map(([id, label]) => `<button type="button" class="ca-toggle-btn ${st.prefs.type === id ? 'on' : ''}" data-ctype="${id}">${label}</button>`).join('')}</div>
      <div class="ca-list-row"><span>Grid lines</span><button type="button" class="ca-toggle-btn ${st.prefs.grid ? 'on' : ''}" id="ca-set-grid">${st.prefs.grid ? 'ON' : 'OFF'}</button></div>
      <div class="ca-cat-head"><span class="ca-cat-pill" style="background:#22c55e"></span><span>Shortcuts (keyboard)</span></div>
      <div class="ca-shortcuts">
        <div><b>Alt+T</b> Trendline</div><div><b>Alt+H</b> Horizontal line</div>
        <div><b>Alt+V</b> Vertical line</div><div><b>Alt+F</b> Fib retracement</div>
        <div><b>Alt+G</b> Fib retest + Golden pocket</div><div><b>F</b> Full screen</div>
        <div><b>Del</b> Delete selected</div><div><b>Ctrl+Z</b> Undo</div>
        <div><b>Esc</b> Cancel / close</div><div>Double tap price axis: reset scale</div>
      </div>
    </div>`;
    sheetBody.querySelectorAll('[data-ctype]').forEach(b => b.addEventListener('click', () => {
      st.prefs.type = b.dataset.ctype; savePrefs(); openChartSettingsSheet(); render();
    }));
    document.getElementById('ca-set-grid')?.addEventListener('click', () => {
      st.prefs.grid = !st.prefs.grid; savePrefs(); openChartSettingsSheet(); render();
    });
    backdrop.classList.remove('hidden');
  };

  // ---- Chart image: download / share (chart only, no buttons) ----
  const buildExportCanvas = () => {
    const pp = st.pointer, sel = st.selectedId;
    st.pointer = null; st.selectedId = null;
    render();
    const sc = canvas.width / Math.max(1, W);
    const headH = Math.round(44 * sc), footH = Math.round(24 * sc);
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = headH + canvas.height + footH;
    const c = out.getContext('2d');
    c.fillStyle = '#0b1220';
    c.fillRect(0, 0, out.width, out.height);
    c.drawImage(canvas, 0, headH);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#f8fafc';
    c.font = `800 ${Math.round(16 * sc)}px Inter, sans-serif`;
    c.fillText(`${pair.replace(/USDT$/, '/USDT')} · ${tf} · ${source}`, Math.round(12 * sc), Math.round(headH / 2));
    const last = candles[candles.length - 1];
    if (last) {
      const chg = last.open > 0 ? ((last.close - last.open) / last.open) * 100 : 0;
      c.textAlign = 'right';
      c.fillStyle = last.close >= last.open ? '#22c55e' : '#ef4444';
      c.font = `800 ${Math.round(15 * sc)}px Inter, sans-serif`;
      c.fillText(`${formatPrice(last.close)}  (${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%)`, out.width - Math.round(12 * sc), Math.round(headH / 2));
    }
    c.fillStyle = '#64748b';
    c.font = `600 ${Math.round(11 * sc)}px Inter, sans-serif`;
    c.textAlign = 'left';
    c.fillText('CryptoAnlais Pro', Math.round(12 * sc), headH + canvas.height + Math.round(footH / 2));
    c.textAlign = 'right';
    c.fillText(new Date().toLocaleString(), out.width - Math.round(12 * sc), headH + canvas.height + Math.round(footH / 2));
    st.pointer = pp; st.selectedId = sel;
    render();
    return out;
  };
  const exportBlob = () => new Promise((resolve) => {
    try { buildExportCanvas().toBlob((b) => resolve(b), 'image/png'); } catch (_) { resolve(null); }
  });
  const exportName = () => `${pair}_${tf}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`;
  const downloadBlob = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  const toast = (t, b) => { if (typeof showToast === 'function') showToast(t, b); };

  const openExportSheet = () => {
    sheetTitle.textContent = 'Chart image';
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const canCopy = typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof window.ClipboardItem === 'function';
    sheetBody.innerHTML = `<div class="ca-list">
      <div style="font-size:12.5px;color:#94a3b8;padding:0 2px 4px;">Only the chart with your drawings is saved (no buttons). Pair, timeframe, price and time are added on top.</div>
      <button type="button" class="ca-big-btn" id="ca-ex-dl">Download PNG</button>
      ${canShare ? '<button type="button" class="ca-big-btn alt" id="ca-ex-share">Share image</button>' : ''}
      ${canCopy ? '<button type="button" class="ca-big-btn alt" id="ca-ex-copy">Copy image</button>' : ''}
    </div>`;
    document.getElementById('ca-ex-dl')?.addEventListener('click', async () => {
      const blob = await exportBlob();
      if (!blob) { toast('Image', 'Could not build the image.'); return; }
      downloadBlob(blob, exportName());
      toast('Downloaded', exportName());
      closeSheet();
    });
    document.getElementById('ca-ex-share')?.addEventListener('click', async () => {
      const blob = await exportBlob();
      if (!blob) { toast('Image', 'Could not build the image.'); return; }
      const file = new File([blob], exportName(), { type: 'image/png' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `${pair} ${tf} analysis` });
        } else {
          downloadBlob(blob, exportName());
          toast('Share', 'Sharing files is not supported here, so the image was downloaded.');
        }
        closeSheet();
      } catch (e) {
        if (!e || e.name !== 'AbortError') toast('Share', 'Share failed. Try Download PNG.');
      }
    });
    document.getElementById('ca-ex-copy')?.addEventListener('click', async () => {
      const blob = await exportBlob();
      if (!blob) { toast('Image', 'Could not build the image.'); return; }
      try {
        await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        toast('Copied', 'Chart image copied to clipboard.');
        closeSheet();
      } catch (_) { toast('Copy', 'Copy was blocked. Use Download PNG.'); }
    });
    backdrop.classList.remove('hidden');
  };

  // ---- Saved analyses (every coin / timeframe you drew on) ----
  const fmtSavedDate = (ms) => (ms ? new Date(ms).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'saved earlier');
  const safeThumb = (t) => (typeof t === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t) ? t : '');
  const openSavedSheet = () => {
    sheetTitle.textContent = 'Saved analyses';
    const idx = syncIndexFromStorage();
    const rows = Object.values(idx)
      .filter(r => r && /^[A-Z0-9]{2,20}USDT$/.test(r.pair || '') && CA_TIMEFRAMES.includes(r.tf))
      .sort((x, y) => (y.updated || 0) - (x.updated || 0));
    if (!rows.length) {
      sheetBody.innerHTML = '<div style="padding:18px;text-align:center;color:#94a3b8;font-size:13px;">No saved analysis yet. Draw something on any coin and it is saved here automatically.</div>';
    } else {
      sheetBody.innerHTML = `<div class="ca-list">${rows.map(r => {
        const cur = r.pair === pair && r.tf === tf;
        const key = escapeHtml(`${r.pair}|${r.tf}`);
        const th = safeThumb(r.thumb);
        return `<div class="ca-saved-row ${cur ? 'current' : ''}">
          <div class="ca-saved-thumb">${th ? `<img src="${th}" alt="" />` : '<span>No preview</span>'}</div>
          <div class="ca-saved-info">
            <div class="ca-saved-title"><b>${escapeHtml(r.pair.replace(/USDT$/, '/USDT'))}</b> · ${escapeHtml(r.tf)}${cur ? ' <span class="ca-pill">open now</span>' : ''}</div>
            <div class="ca-saved-meta">${Number(r.count) || 0} drawing(s) · ${escapeHtml(fmtSavedDate(r.updated))}</div>
            ${r.note ? `<div class="ca-saved-note">${escapeHtml(String(r.note).slice(0, 140))}</div>` : ''}
            <div class="ca-saved-actions">
              <button type="button" class="ca-toggle-btn on" data-sav-open="${key}">${cur ? 'Close' : 'Open'}</button>
              <button type="button" class="ca-toggle-btn" data-sav-note="${key}">Note</button>
              <button type="button" class="ca-toggle-btn danger" data-sav-del="${key}">Delete</button>
            </div>
          </div>
        </div>`;
      }).join('')}</div>`;
    }
    const parseKey = (k) => { const [pr, tfx] = String(k).split('|'); return { pr, tfx }; };
    sheetBody.querySelectorAll('[data-sav-open]').forEach(b => b.addEventListener('click', () => {
      const { pr, tfx } = parseKey(b.dataset.savOpen);
      closeSheet();
      if (pr === pair && tfx === tf) return;
      if (typeof onOpenAnalysis === 'function') onOpenAnalysis({ pair: pr, tf: tfx });
    }));
    sheetBody.querySelectorAll('[data-sav-note]').forEach(b => b.addEventListener('click', () => {
      const { pr, tfx } = parseKey(b.dataset.savNote);
      const all = readIndex();
      const row = all[`${pr}|${tfx}`];
      if (!row) return;
      const v = window.prompt('Note for this analysis:', row.note || '');
      if (v === null) return;
      row.note = v.slice(0, 140);
      writeIndex(all);
      openSavedSheet();
    }));
    sheetBody.querySelectorAll('[data-sav-del]').forEach(b => b.addEventListener('click', () => {
      const { pr, tfx } = parseKey(b.dataset.savDel);
      if (!window.confirm(`Delete saved analysis ${pr.replace(/USDT$/, '/USDT')} ${tfx}?`)) return;
      try { localStorage.removeItem(`ca_drawings_${pr}_${tfx}`); } catch (_) {}
      const all = readIndex();
      delete all[`${pr}|${tfx}`];
      writeIndex(all);
      if (pr === pair && tfx === tf) { st.drawings = []; st.selectedId = null; st.undoStack = []; syncUI(); render(); }
      openSavedSheet();
    }));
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
  document.getElementById('ca-btn-undo')?.addEventListener('click', undoLast);
  document.getElementById('ca-btn-saved')?.addEventListener('click', openSavedSheet);
  document.getElementById('ca-btn-chartset')?.addEventListener('click', openChartSettingsSheet);
  document.getElementById('ca-btn-export')?.addEventListener('click', openExportSheet);
  document.getElementById('ca-btn-fs')?.addEventListener('click', () => setFullscreen(!caFs));
  document.getElementById('ca-btn-back')?.addEventListener('click', () => setFullscreen(false));
  document.getElementById('ca-sel-set')?.addEventListener('click', openStyleSheet);
  jumpBtn?.addEventListener('click', () => {
    st.viewEnd = candles.length + (ideaOn() ? AHEAD : 10);
    st.yPan = 0; st.yZoom = 1;
    render();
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
    if (d && !d.locked) { pushUndo(); d.color = b.dataset.caColor; saveDrawings(true); render(); }
  }));
  document.getElementById('ca-sel-del')?.addEventListener('click', deleteSelected);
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
      if (candles.length > 500) {
        candles.shift();
        // keep drawings on the same candle after the oldest one is dropped
        for (const dr of st.drawings) for (const pt of dr.pts) pt.barIdx -= 1;
        if (st.draft) for (const pt of st.draft.pts) pt.barIdx -= 1;
      } else st.viewEnd += 1;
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

  // ---- Full screen (CSS layout + native Fullscreen API where the browser allows it) ----
  let nativeFs = false;
  const syncFsBtn = () => {
    const b = document.getElementById('ca-btn-fs');
    if (b) { b.classList.toggle('active', caFs); b.title = caFs ? 'Exit full screen (F / Esc)' : 'Full screen (F)'; }
  };
  const setFullscreen = (on) => {
    if (!!on !== caFs) { if (on) fsDone = onBack(() => { fsDone = null; if (caFs) fsSet?.(false); }); else { fsDone?.(); fsDone = null; } }
    caFs = !!on;
    document.getElementById('ca-shell')?.classList.toggle('ca-fs', caFs);
    document.body.classList.toggle('ca-fs-lock', caFs);
    const root = document.documentElement;
    if (caFs) {
      if (!document.fullscreenElement) {
        try {
          const req = root.requestFullscreen || root.webkitRequestFullscreen;
          const pr = req ? req.call(root) : null;
          if (pr && pr.then) pr.then(() => { nativeFs = true; }).catch(() => { nativeFs = false; });
        } catch (_) { nativeFs = false; }
      }
    } else if (document.fullscreenElement) {
      try { const pr = document.exitFullscreen(); if (pr && pr.catch) pr.catch(() => {}); } catch (_) {}
    }
    syncFsBtn();
    requestAnimationFrame(() => { render(); setTimeout(render, 150); });
  };
  fsSet = setFullscreen;
  const onFsChange = () => {
    if (!document.fullscreenElement) {
      const was = nativeFs;
      nativeFs = false;
      if (was && caFs) setFullscreen(false);     // the person pressed Esc / swiped out of native full screen
    }
  };
  document.addEventListener('fullscreenchange', onFsChange);
  if (caFs) document.body.classList.add('ca-fs-lock');
  syncFsBtn();

  // ---- Keyboard shortcuts ----
  const ALT_TOOLS = { KeyT: 'trendline', KeyH: 'hline', KeyV: 'vline', KeyF: 'fib_retracement', KeyG: 'fib_retest' };
  const onKey = (ev) => {
    const tg = ev.target;
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (!document.getElementById('ca-canvas')) return;
    const sheetOpen = backdrop && !backdrop.classList.contains('hidden');
    if (ev.key === 'Escape') {
      if (sheetOpen) closeSheet();
      else if (st.draft || st.measureDraft || st.tool !== 'cursor') { st.draft = null; st.measureDraft = null; setTool('cursor'); }
      else if (caFs) setFullscreen(false);
      return;
    }
    if (sheetOpen) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undoLast(); return; }
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      if (st.selectedId) { ev.preventDefault(); deleteSelected(); }
      return;
    }
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && ALT_TOOLS[ev.code]) {
      ev.preventDefault();
      setTool(ALT_TOOLS[ev.code]);
      return;
    }
    if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && ev.key.toLowerCase() === 'f') { setFullscreen(!caFs); }
  };
  window.addEventListener('keydown', onKey);

  // 1-second timer for live candle countdown
  const tickTimer = setInterval(render, 1000);
  const onResize = () => render();
  window.addEventListener('resize', onResize);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => render()) : null;
  if (ro) ro.observe(stage);

  updateOHLC(candles.length - 1);
  syncUI();
  requestAnimationFrame(render);

  activeCleanup = () => {
    alive = false;
    clearTimeout(thumbTimer);
    stopLiveWs();
    clearInterval(tickTimer);
    if (ro) ro.disconnect();
    document.removeEventListener('fullscreenchange', onFsChange);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', onPointerUp);
  };
}
