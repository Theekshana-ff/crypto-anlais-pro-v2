# CryptoAnlais Pro v2.1 — Audited & Fixed Technical Analysis Web App

Complete mobile-first **Crypto Technical Analysis** web application preserving the Home Dashboard and all 10 analysis pages, audited and hardened for **Termux (Android)**, **GitHub**, and **Vercel**.

## Run Locally / Termux
```bash
node server.js
```
Run automated tests:
```bash
npm test
```


## v2.4.0 changes

**Today's top coins**
- Home strip is now built only from live Binance 24h tickers (no hard-coded sample coins, no stablecoins, min $20M 24h volume).
- Tabs: Hot (biggest move x liquidity), Gainers, Losers, Volume. Market Scanner uses the Hot list.

**SMC entry / SL / TP engine (`public/js/indicators.js`)**
- Liquidity sweep is mandatory and the structure break must come AFTER the sweep.
- Longs only from Discount, shorts only from Premium.
- Entry is the real price: MARKET (last close) when triggered, otherwise a LIMIT at the zone mid.
- SL sits beyond the sweep wick / zone (+0.3 ATR); min 0.8 ATR, setups wider than 3.5 ATR are rejected.
- TP1/2/3 are real liquidity (major swing highs/lows, PDH/PDL, PWH/PWL, equal highs/lows). The 50% "EQ" level is no longer a target.
- RR is calculated after fees; TP1 must pay >= 1:1 and TP2 >= 1:1.5.
- Trigger candle needs a strong body and must not be chasing (<= 1 ATR from the zone). Invalidation uses the wick.

**Backtest**
- New SMC Signal Engine backtest (limit-order fills, 50% at TP1, break-even, TP2). The old EMA/RSI test is kept and labelled as a reference.
- Candle limit raised to 1000 for the backtest page.

Run `npm test` for the audit suite (includes new top-coin, SMC invariant and backtest mechanics tests).
