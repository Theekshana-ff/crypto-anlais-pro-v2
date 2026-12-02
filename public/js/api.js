import { mergeLiveTickers, getCoinByPair } from './coins.js';

const TF_MAP = {
  '15m': '15m',
  '1H': '1h',
  '4H': '4h',
  '1D': '1d'
};

const TF_MS = {
  '15m': 15 * 60 * 1000,
  '1H': 60 * 60 * 1000,
  '4H': 4 * 60 * 60 * 1000,
  '1D': 24 * 60 * 60 * 1000
};

const klineCache = new Map();

async function fetchWithTimeout(url, ms = 6500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

export async function loadAllTickers() {
  const endpoints = [
    'https://data-api.binance.vision/api/v3/ticker/24hr',
    'https://api.binance.com/api/v3/ticker/24hr',
    '/api/tickers'
  ];
  for (const url of endpoints) {
    try {
      const data = await fetchWithTimeout(url, 7000);
      if (Array.isArray(data) && data.length > 50) {
        mergeLiveTickers(data);
        return true;
      }
    } catch (_) {}
  }
  return false;
}

// Deterministic realistic fallback candles if offline or rate-limited
function generateSimulatedCandles(pair, tf, count = 210) {
  const coin = getCoinByPair(pair);
  const targetClose = coin.price || 67420;
  let seed = 0;
  const key = `${pair}_${tf}`;
  for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) >>> 0;
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const stepMs = TF_MS[tf] || TF_MS['4H'];
  const now = Date.now();
  const alignedEnd = Math.floor(now / stepMs) * stepMs;

  const raw = [];
  let p = targetClose * (0.9 + rand() * 0.12);
  const volScale = tf === '15m' ? 0.005 : tf === '1H' ? 0.009 : tf === '4H' ? 0.015 : 0.026;

  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 14) * volScale * 0.35 + Math.cos(i / 29) * volScale * 0.25;
    const drift = (rand() - 0.485) * volScale + wave;
    const open = p;
    const close = Math.max(open * (1 + drift), open * 0.5);
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const high = bodyMax * (1 + rand() * volScale * 0.55);
    const low = bodyMin * (1 - rand() * volScale * 0.55);
    const volume = (500 + rand() * 4500) * (1 + Math.abs(drift) * 40);
    raw.push({
      time: alignedEnd - (count - i) * stepMs,
      open, high, low, close, volume
    });
    p = close;
  }

  // Scale so final closed candle matches coin price
  const scale = targetClose / raw[raw.length - 1].close;
  return raw.map(c => ({
    time: c.time,
    open: c.open * scale,
    high: c.high * scale,
    low: c.low * scale,
    close: c.close * scale,
    volume: c.volume
  }));
}

// Fetch CLOSED candles (drops the currently forming last live candle for Closed Candle Rule!)
export async function fetchCandles(pair, tf = '4H', limit = 210) {
  const interval = TF_MAP[tf] || '4h';
  const cacheKey = `${pair}_${interval}`;
  const cached = klineCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 25000) {
    return cached;
  }

  const urls = [
    `https://data-api.binance.vision/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`,
    `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`,
    `/api/klines?symbol=${pair}&interval=${interval}&limit=${limit}`
  ];

  for (const url of urls) {
    try {
      const data = await fetchWithTimeout(url, 6500);
      if (Array.isArray(data) && data.length >= 40) {
        const all = data.map(k => ({
          time: Number(k[0]),
          open: parseFloat(k[1]),
          high: parseFloat(k[2]),
          low: parseFloat(k[3]),
          close: parseFloat(k[4]),
          volume: parseFloat(k[5]),
          closeTime: Number(k[6])
        }));
        const liveCandle = all[all.length - 1];
        // Drop still-open candle so indicators never repaint ("Closed candle නීතිය")
        const closed = all.slice(0, -1);
        const result = { candles: closed, livePrice: liveCandle.close, isLive: true, ts: Date.now() };
        klineCache.set(cacheKey, result);
        return result;
      }
    } catch (_) {}
  }

  const sim = generateSimulatedCandles(pair, tf, limit);
  const result = { candles: sim, livePrice: sim[sim.length - 1].close, isLive: false, ts: Date.now() };
  klineCache.set(cacheKey, result);
  return result;
}

const FALLBACK_NEWS = [
  {
    title: 'Bitcoin Holds Key Support Above Major Demand Zone as Institutional Volume Rises',
    body: 'Spot inflows remain steady on 4H and Daily timeframes while traders watch overhead liquidity near previous weekly highs.',
    source: 'CryptoAnlais Desk',
    categories: 'BTC',
    published_on: Math.floor(Date.now() / 1000) - 1800,
    url: 'https://www.coindesk.com/'
  },
  {
    title: 'Ethereum Layer-2 Activity Surges With Strong DeFi Liquidity Expansion',
    body: 'Network throughput hits fresh highs as ETH maintains bullish alignment above EMA 50 and EMA 200.',
    source: 'Market Watch',
    categories: 'ETH',
    published_on: Math.floor(Date.now() / 1000) - 5400,
    url: 'https://cointelegraph.com/'
  },
  {
    title: 'Solana Ecosystem DEX Volume Outpaces Competitors Amid Altcoin Momentum',
    body: 'SOL traders monitor Fibonacci 0.618 Golden Pocket retracement levels for continuation setups.',
    source: 'OnChain Pulse',
    categories: 'SOL',
    published_on: Math.floor(Date.now() / 1000) - 9200,
    url: 'https://decrypt.co/'
  },
  {
    title: 'Altcoin Volatility Squeezes Signal Upcoming Breakout Moves Across Major Pairs',
    body: 'Bollinger Bandwidth compression on 4H charts highlights potential high-momentum expansion windows.',
    source: 'TA Insights',
    categories: 'BNB',
    published_on: Math.floor(Date.now() / 1000) - 14400,
    url: 'https://www.theblock.co/'
  }
];

let cachedNews = null;

export async function fetchCryptoNews() {
  if (cachedNews && Date.now() - cachedNews.ts < 180000) return cachedNews.items;

  const sources = [
    async () => {
      const r = await fetchWithTimeout('/api/news', 5000);
      if (r && r.ok && Array.isArray(r.news) && r.news.length) return r.news;
      throw new Error('empty');
    },
    async () => {
      const r = await fetchWithTimeout('https://min-api.cryptocompare.com/data/v2/news/?lang=EN', 6000);
      if (r && Array.isArray(r.Data) && r.Data.length) {
        return r.Data.slice(0, 10).map(n => ({
          title: n.title,
          body: (n.body || '').slice(0, 150),
          url: n.url,
          source: n.source_info?.name || n.source || 'Crypto News',
          published_on: n.published_on,
          categories: (n.categories || 'BTC').split('|')[0]
        }));
      }
      throw new Error('empty');
    }
  ];

  for (const fn of sources) {
    try {
      const items = await fn();
      cachedNews = { items, ts: Date.now() };
      return items;
    } catch (_) {}
  }
  return FALLBACK_NEWS;
}
