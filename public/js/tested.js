// Coins the 4H breakout rule was measured on, and what came out: wins %, average R after 0.15% costs. Used by the card, the scanner, the results page and Telegram.
export const TESTED = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'LINK', 'AVAX', 'LTC'];
// Added in v2.75.0. Chosen by trading volume and history before their results were seen; the rule was not tuned on them, and it does worse there.
export const ADDED = ['ZEC', 'NEAR', 'UNI', 'BCH', 'FIL', 'AAVE', 'DOT', 'CRV', 'INJ', 'ZIL'];
export const COINS = [...TESTED, ...ADDED];
const FIRST = { n: 2297, win: 54, r: 0.05, yes: [1144, 56.6, 0.10], no: [1159, 52.4, 0.01] };
const NEW = { n: 2200, win: 52, r: 0.02, yes: [1011, 53.3, 0.05], no: [1189, 51.1, 0] };
export const testOf = base => TESTED.includes(base) ? FIRST : ADDED.includes(base) ? NEW : null;
export const STRONG_TEST = FIRST;
export const ALL_TEST = { n: 4497, win: 53, r: 0.04 };      // both groups together
