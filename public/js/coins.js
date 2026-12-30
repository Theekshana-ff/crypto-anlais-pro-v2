export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch (_) {
    return null;
  }
}

// Built-in Top Coins Directory (works immediately even offline; enriched live from Binance 24h tickers)
export const BASE_COINS = [
  { base: 'BTC', pair: 'BTCUSDT', name: 'Bitcoin', price: 67420, change: 1.82, vol: 28500000000 },
  { base: 'ETH', pair: 'ETHUSDT', name: 'Ethereum', price: 3480, change: 2.15, vol: 14200000000 },
  { base: 'SOL', pair: 'SOLUSDT', name: 'Solana', price: 178.4, change: 4.35, vol: 4100000000 },
  { base: 'BNB', pair: 'BNBUSDT', name: 'BNB', price: 612.5, change: 1.14, vol: 1950000000 },
  { base: 'XRP', pair: 'XRPUSDT', name: 'XRP', price: 0.642, change: -0.85, vol: 1800000000 },
  { base: 'DOGE', pair: 'DOGEUSDT', name: 'Dogecoin', price: 0.168, change: 5.20, vol: 1650000000 },
  { base: 'ADA', pair: 'ADAUSDT', name: 'Cardano', price: 0.585, change: 1.42, vol: 740000000 },
  { base: 'TRX', pair: 'TRXUSDT', name: 'TRON', price: 0.164, change: 0.91, vol: 620000000 },
  { base: 'AVAX', pair: 'AVAXUSDT', name: 'Avalanche', price: 36.8, change: 2.85, vol: 580000000 },
  { base: 'TON', pair: 'TONUSDT', name: 'Toncoin', price: 5.42, change: 3.12, vol: 490000000 },
  { base: 'SHIB', pair: 'SHIBUSDT', name: 'Shiba Inu', price: 0.0000248, change: 3.90, vol: 540000000 },
  { base: 'PEPE', pair: 'PEPEUSDT', name: 'Pepe', price: 0.0000118, change: 6.45, vol: 890000000 },
  { base: 'SUI', pair: 'SUIUSDT', name: 'Sui', price: 2.18, change: 5.75, vol: 720000000 },
  { base: 'LINK', pair: 'LINKUSDT', name: 'Chainlink', price: 16.45, change: 1.95, vol: 460000000 },
  { base: 'DOT', pair: 'DOTUSDT', name: 'Polkadot', price: 6.92, change: -1.10, vol: 310000000 },
  { base: 'LTC', pair: 'LTCUSDT', name: 'Litecoin', price: 82.4, change: 0.65, vol: 410000000 },
  { base: 'NEAR', pair: 'NEARUSDT', name: 'NEAR Protocol', price: 5.38, change: 2.40, vol: 370000000 },
  { base: 'UNI', pair: 'UNIUSDT', name: 'Uniswap', price: 9.85, change: 1.32, vol: 290000000 },
  { base: 'APT', pair: 'APTUSDT', name: 'Aptos', price: 9.42, change: 3.24, vol: 340000000 },
  { base: 'ARB', pair: 'ARBUSDT', name: 'Arbitrum', price: 0.94, change: -0.62, vol: 315000000 },
  { base: 'OP', pair: 'OPUSDT', name: 'Optimism', price: 1.88, change: 1.55, vol: 245000000 },
  { base: 'POL', pair: 'POLUSDT', name: 'Polygon', price: 0.54, change: 0.88, vol: 260000000 },
  { base: 'MATIC', pair: 'MATICUSDT', name: 'Polygon (MATIC)', price: 0.54, change: 0.88, vol: 220000000 },
  { base: 'ATOM', pair: 'ATOMUSDT', name: 'Cosmos', price: 6.45, change: -0.45, vol: 190000000 },
  { base: 'FIL', pair: 'FILUSDT', name: 'Filecoin', price: 5.12, change: 1.75, vol: 215000000 },
  { base: 'INJ', pair: 'INJUSDT', name: 'Injective', price: 24.6, change: 4.10, vol: 280000000 },
  { base: 'RENDER', pair: 'RENDERUSDT', name: 'Render', price: 7.45, change: 3.60, vol: 250000000 },
  { base: 'FET', pair: 'FETUSDT', name: 'Artificial Superintelligence', price: 1.48, change: 2.95, vol: 265000000 },
  { base: 'WIF', pair: 'WIFUSDT', name: 'dogwifhat', price: 2.42, change: 5.12, vol: 430000000 },
  { base: 'BONK', pair: 'BONKUSDT', name: 'Bonk', price: 0.0000264, change: 4.25, vol: 360000000 },
  { base: 'FLOKI', pair: 'FLOKIUSDT', name: 'Floki', price: 0.000168, change: 2.88, vol: 295000000 },
  { base: 'AAVE', pair: 'AAVEUSDT', name: 'Aave', price: 162.4, change: 2.34, vol: 270000000 },
  { base: 'BCH', pair: 'BCHUSDT', name: 'Bitcoin Cash', price: 398.5, change: 1.12, vol: 310000000 },
  { base: 'ETC', pair: 'ETCUSDT', name: 'Ethereum Classic', price: 23.4, change: -0.35, vol: 185000000 },
  { base: 'XLM', pair: 'XLMUSDT', name: 'Stellar', price: 0.118, change: 0.94, vol: 140000000 },
  { base: 'HBAR', pair: 'HBARUSDT', name: 'Hedera', price: 0.082, change: 1.84, vol: 155000000 },
  { base: 'VET', pair: 'VETUSDT', name: 'VeChain', price: 0.031, change: 0.72, vol: 120000000 },
  { base: 'ALGO', pair: 'ALGOUSDT', name: 'Algorand', price: 0.165, change: -0.92, vol: 110000000 },
  { base: 'ICP', pair: 'ICPUSDT', name: 'Internet Computer', price: 9.75, change: 1.66, vol: 175000000 },
  { base: 'STX', pair: 'STXUSDT', name: 'Stacks', price: 1.96, change: 2.74, vol: 165000000 },
  { base: 'SEI', pair: 'SEIUSDT', name: 'Sei', price: 0.46, change: 3.85, vol: 195000000 },
  { base: 'TIA', pair: 'TIAUSDT', name: 'Celestia', price: 6.12, change: 2.18, vol: 210000000 },
  { base: 'RUNE', pair: 'RUNEUSDT', name: 'THORChain', price: 5.24, change: 1.92, vol: 180000000 },
  { base: 'GALA', pair: 'GALAUSDT', name: 'Gala', price: 0.0285, change: 2.40, vol: 150000000 },
  { base: 'SAND', pair: 'SANDUSDT', name: 'The Sandbox', price: 0.365, change: 1.15, vol: 130000000 },
  { base: 'MANA', pair: 'MANAUSDT', name: 'Decentraland', price: 0.392, change: 0.95, vol: 125000000 },
  { base: 'GRT', pair: 'GRTUSDT', name: 'The Graph', price: 0.214, change: 1.72, vol: 135000000 },
  { base: 'CRV', pair: 'CRVUSDT', name: 'Curve DAO', price: 0.348, change: -1.25, vol: 115000000 },
  { base: 'MKR', pair: 'MKRUSDT', name: 'Maker', price: 1840, change: 0.85, vol: 145000000 },
  { base: 'LDO', pair: 'LDOUSDT', name: 'Lido DAO', price: 1.44, change: 1.60, vol: 140000000 },
  { base: 'JUP', pair: 'JUPUSDT', name: 'Jupiter', price: 0.98, change: 3.40, vol: 185000000 },
  { base: 'WLD', pair: 'WLDUSDT', name: 'Worldcoin', price: 2.15, change: 2.25, vol: 225000000 },
  { base: 'ORDI', pair: 'ORDIUSDT', name: 'ORDI', price: 36.4, change: 4.15, vol: 215000000 },
  { base: 'NOT', pair: 'NOTUSDT', name: 'Notcoin', price: 0.0086, change: 3.10, vol: 190000000 },
  { base: 'ENA', pair: 'ENAUSDT', name: 'Ethena', price: 0.44, change: 4.65, vol: 230000000 },
  { base: 'ONDO', pair: 'ONDOUSDT', name: 'Ondo Finance', price: 0.88, change: 2.75, vol: 165000000 },
  { base: 'PYTH', pair: 'PYTHUSDT', name: 'Pyth Network', price: 0.38, change: 1.90, vol: 125000000 },
  { base: 'PENDLE', pair: 'PENDLEUSDT', name: 'Pendle', price: 4.65, change: 3.50, vol: 145000000 },
  { base: 'CAKE', pair: 'CAKEUSDT', name: 'PancakeSwap', price: 2.12, change: 0.80, vol: 95000000 },
  { base: 'TAO', pair: 'TAOUSDT', name: 'Bittensor', price: 545.0, change: 5.40, vol: 290000000 }
];

const KNOWN_NAMES = Object.fromEntries(BASE_COINS.map(c => [c.base, c.name]));

export let coinCatalog = BASE_COINS.map(c => ({ ...c }));

// Old Binance leveraged tokens (BTCUP, ETHDOWN, BULL...). Real coins such as JUP and SYRUP also end in UP and must stay.
const LEVERAGED_RE = /^(?:(?:1INCH|AAVE|ADA|BCH|BNB|BTC|DOT|EOS|ETH|FIL|LINK|LTC|SUSHI|SXP|TRX|UNI|XLM|XRP|XTZ|YFI)(?:UP|DOWN)|(?:|BNB|EOS|ETH|XRP)(?:BULL|BEAR))$/;
export function mergeLiveTickers(tickers) {
  if (!Array.isArray(tickers) || !tickers.length) return;
  const map = new Map();
  for (const c of coinCatalog) map.set(c.pair, { ...c, live: false });

  for (const t of tickers) {
    if (!t || typeof t.symbol !== 'string' || !t.symbol.endsWith('USDT')) continue;
    const base = t.symbol.slice(0, -4).replace(/[^A-Z0-9]/g, '');
    if (!base || LEVERAGED_RE.test(base)) continue;
    const price = parseFloat(t.lastPrice);
    const change = parseFloat(t.priceChangePercent);
    const vol = parseFloat(t.quoteVolume);
    if (!Number.isFinite(price) || price <= 0) continue;

    const existing = map.get(t.symbol);
    map.set(t.symbol, {
      base,
      pair: t.symbol,
      name: existing?.name || KNOWN_NAMES[base] || base,
      price,
      change: Number.isFinite(change) ? change : 0,
      vol: Number.isFinite(vol) && vol >= 0 ? vol : 0,
      live: true,
      src: t.src || existing?.src || 'bn',
      perp: !!t.bbp || t.src === 'bbp',
      high24h: Number.isFinite(parseFloat(t.highPrice)) && parseFloat(t.highPrice) > 0 ? parseFloat(t.highPrice) : price * 1.02,
      low24h: Number.isFinite(parseFloat(t.lowPrice)) && parseFloat(t.lowPrice) > 0 ? parseFloat(t.lowPrice) : price * 0.98
    });
  }

  coinCatalog = Array.from(map.values()).sort((a, b) => (b.vol || 0) - (a.vol || 0));
  lastTickerUpdate = Date.now();
}

// ---------------------------------------------------------------------------
// TODAY'S TOP COINS (dynamic, built ONLY from live 24h tickers)
// The old list was simply "highest volume" mixed with hard-coded sample coins,
// so it was always the same 12 coins. Now it is ranked by what is moving today.
// ---------------------------------------------------------------------------
let lastTickerUpdate = 0;

export function hasLiveTickers() {
  return coinCatalog.some(c => c.live);
}

export function getTickerUpdatedAt() {
  return lastTickerUpdate;
}

const NON_TRADABLE_BASES = new Set([
  'USDC', 'FDUSD', 'TUSD', 'USDP', 'DAI', 'BUSD', 'USDD', 'USD1', 'XUSD', 'PYUSD', 'RLUSD', 'USDE', 'USDS', 'BFUSD',
  'EUR', 'EURI', 'AEUR', 'GBP', 'TRY', 'BRL', 'ARS', 'JPY', 'AUD', 'UAH', 'RUB', 'PLN', 'RON', 'CZK',
  'WBTC', 'WBETH', 'BETH', 'WBNB'
]);

// Minimum 24h turnover (USDT) so illiquid / manipulated coins never appear as "top".
export const MIN_TOP_VOLUME_USDT = 20_000_000;

export const TOP_MODES = [
  { id: 'hot', label: '🔥 Hot' },
  { id: 'gainers', label: '🚀 Gainers' },
  { id: 'losers', label: '🔻 Losers' },
  { id: 'volume', label: '💰 Volume' }
];

export function getTopCoins(mode = 'hot', limit = 12, minVol = MIN_TOP_VOLUME_USDT) {
  const live = coinCatalog.filter(c =>
    c.live && !NON_TRADABLE_BASES.has(c.base) && Number.isFinite(c.change) && (c.vol || 0) >= minVol
  );

  // Offline / tickers not loaded yet: show the built-in sample list (clearly flagged by hasLiveTickers() = false).
  if (live.length < Math.min(limit, 6)) {
    return coinCatalog.filter(c => !NON_TRADABLE_BASES.has(c.base)).slice(0, limit);
  }

  const list = live.slice();
  switch (mode) {
    case 'gainers': list.sort((a, b) => b.change - a.change); break;
    case 'losers': list.sort((a, b) => a.change - b.change); break;
    case 'volume': list.sort((a, b) => (b.vol || 0) - (a.vol || 0)); break;
    case 'hot':
    default: {
      // Hot = biggest 24h move (either direction) weighted by how much money is trading it.
      const score = c => Math.abs(c.change) * Math.log10((c.vol || 1) + 1);
      list.sort((a, b) => score(b) - score(a));
    }
  }
  return list.slice(0, limit);
}

// v2.54.0: which Bybit perpetual carries this coin's order flow. Meme coins trade as 1000PEPEUSDT / SHIB1000USDT style contracts:
// 1 contract = `mult` coins, so prices must be divided and sizes multiplied by `mult` to match the spot chart.
// Until the live list is loaded (no perp flags yet) the plain pair is trusted, exactly as before.
export function bybitPerpFor(pair) {
  const p = String(pair || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const plain = { symbol: p, mult: 1 };
  if (!coinCatalog.some(c => c.perp)) return plain;
  const own = coinCatalog.find(c => c.pair === p);
  if (!own || own.perp) return plain;
  const base = p.replace(/USDT$/, '');
  for (const m of [1000, 10000, 100000, 1000000, 10000000]) {
    for (const cand of [`${m}${base}USDT`, `${base}${m}USDT`]) {
      const c = coinCatalog.find(x => x.pair === cand && x.perp);
      if (!c) continue;
      const ratio = own.price > 0 && c.price > 0 ? c.price / own.price : m;
      if (ratio > m * 0.5 && ratio < m * 2) return { symbol: cand, mult: m };   // price sanity check: never rescale a different coin
    }
  }
  return plain;
}

export function getCoinByPair(pair) {
  const clean = String(pair || 'BTCUSDT').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const found = coinCatalog.find(c => c.pair === clean) || coinCatalog.find(c => c.base === clean);
  if (found) return found;
  const base = clean.replace(/USDT$/, '') || 'BTC';
  return {
    base,
    pair: `${base}USDT`,
    name: KNOWN_NAMES[base] || base,
    price: 1,
    change: 0,
    vol: 0
  };
}

export function searchCoins(query, limit = 12) {
  const q = String(query || '').trim().toUpperCase().replace('/', '');
  if (!q) return coinCatalog.slice(0, limit);

  const scored = [];
  for (const c of coinCatalog) {
    const baseU = c.base.toUpperCase();
    const pairU = c.pair.toUpperCase();
    const nameU = c.name.toUpperCase();
    let score = 0;
    if (baseU === q || pairU === q) score = 1000;
    else if (baseU.startsWith(q)) score = 700 + Math.min(200, Math.log10((c.vol || 1) + 1) * 15);
    else if (nameU.startsWith(q)) score = 500 + Math.min(200, Math.log10((c.vol || 1) + 1) * 15);
    else if (pairU.includes(q) || nameU.includes(q)) score = 200 + Math.min(200, Math.log10((c.vol || 1) + 1) * 15);

    if (score > 0) scored.push({ coin: c, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(s => s.coin);
}

const PALETTE = [
  ['#f59e0b', '#d97706'], ['#2563eb', '#1d4ed8'], ['#10b981', '#059669'],
  ['#8b5cf6', '#6d28d9'], ['#ec4899', '#db2777'], ['#06b6d4', '#0891b2'],
  ['#ef4444', '#dc2626'], ['#6366f1', '#4f46e5']
];

export function getFallbackLogoSvg(base) {
  const sym = String(base || 'C').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'C';
  let hash = 0;
  for (let i = 0; i < sym.length; i++) hash = sym.charCodeAt(i) + ((hash << 5) - hash);
  const [c1, c2] = PALETTE[Math.abs(hash) % PALETTE.length];
  const fontSize = sym.length <= 2 ? 15 : sym.length === 3 ? 12 : 10;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="url(#g)"/><text x="20" y="20" dy=".35em" text-anchor="middle" fill="#fff" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="${fontSize}">${sym}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function coinLogoHtml(base, extraClass = '') {
  const sym = String(base || 'BTC').toLowerCase().replace(/[^a-z0-9]/g, '') || 'btc';
  const safeBase = escapeHtml(base || 'BTC');
  const safeClass = String(extraClass || '').replace(/[^a-zA-Z0-9_\- ]/g, '');
  const primary = `https://assets.coincap.io/assets/icons/${sym}@2x.png`;
  const secondary = `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${sym}.png`;
  const tertiary = `https://cdn.jsdelivr.net/npm/cryptocurrency-icons@0.18.1/svg/color/${sym}.svg`;
  const fallback = getFallbackLogoSvg(base);
  return `<img class="coin-logo ${safeClass}" src="${primary}" alt="${safeBase}" loading="lazy" data-fb1="${secondary}" data-fb2="${tertiary}" data-fb3="${fallback}" />`;
}

export function formatPrice(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  if (n < 0) return `-${formatPrice(-n)}`;
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  // every step an exchange quotes: a price is never rounded to a coarser one
  const [min, max] = n >= 100 ? [2, 2] : n >= 10 ? [2, 4] : n >= 1 ? [3, 4] : n >= 0.1 ? [4, 5] : n >= 0.01 ? [4, 6] : n >= 0.001 ? [6, 7] : n >= 0.0001 ? [6, 8] : [8, n > 0 && n < 1e-6 ? 12 : 10];
  return n.toLocaleString('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
}

// The same price for the narrow scale of a chart: 0.0000065545 -> 0.0₅65545 (five zeros after the point)
export function axisPrice(val) {
  const n = Number(val);
  if (n >= 1e5) return n.toLocaleString('en-US', { maximumFractionDigits: 0 });      // 123,456.79 is wider than the scale
  if (!(n > 0 && n < 0.001)) return formatPrice(val);
  const [digits, exp] = n.toExponential(4).split('e-');
  return `0.0${[...String(exp - 1)].map((d) => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}${digits.replace('.', '').replace(/0+$/, '')}`;
}

export function formatPct(val, showSign = true) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0.0%';
  const sign = showSign && n > 0 ? '+' : '';
  return `${sign}${n.toFixed(1)}%`;
}

export function formatCompactVol(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '$0';
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}
