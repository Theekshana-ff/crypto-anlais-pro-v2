# CryptoAnlais Pro v2 — Crypto Technical Analysis Web App

Complete mobile-first **Crypto Technical Analysis** web application built to match the full design plan and all 10 analysis methods. Runs seamlessly on **Termux (Android)**, **GitHub**, and **Vercel** with **zero npm build dependencies**.

## What's Included
- **Home Dashboard**:
  - Top bar: Website Name (`A`), **Auto-Detect Coin Search** (`Z`) with **4-Tier Coin Logos**, Live Date & Time (`B`)
  - Sub-bar: Slide-Out Menu (`C`) + **Top Coins Today** strip (`D`) with live prices, `%` changes & Coin Logos
  - Main Live Candlestick + Volume Chart (`E`) with tap/hover **OHLC Inspector**
  - Interactive **Top Crypto Technical Analysis Methods** 3-column table (tap any row to jump directly to that analysis page)
  - Live **Top Crypto News** feed (`F`)
- **10 Technical Analysis Pages (Closed Candles Only — No Repaint)**:
  1. **Crypto Zones** — Support & Resistance + Supply/Demand Zones (Fresh / Tested / Broken)
  2. **SMC / ICT** — Order Blocks, FVG, BOS/CHoCH, Multi-Timeframe Bias (1D/4H/15m), Premium/Discount/OTE, PWH/PDH/PDL/PWL, UTC Kill Zones & Long Setup Checklist
  3. **Patterns** — Live Candlestick & Chart Pattern Detection + Full Visual SVG Guide (16 Patterns)
  4. **Moving Averages** — EMA 20, 50 & 200 + Golden/Death Cross Detection
  5. **Ichimoku Cloud** — Tenkan, Kijun, Senkou A/B Cloud & Chikou Span
  6. **RSI (14)** — Overbought/Oversold (70/30) + Divergence Detection
  7. **MACD (12, 26, 9)** — MACD Line, Signal Line, Histogram & Crossover Tracker
  8. **Bollinger Bands (20, 2)** — Upper/Lower Bands, SMA 20, Bandwidth, %B & Squeeze Detector
  9. **Volume Profile (VPVR) & VWAP** — Right-side Horizontal Volume Histogram, POC, VAH/VAL (70% Value Area) & VWAP
  10. **Fibonacci** — Auto-Updating Retracement (0.618 Golden Pocket) & Extension Targets (TP2, TP3, TP4)
- **Server & Vercel Serverless Proxies**: `/api/tickers`, `/api/klines`, and `/api/news` included in both `server.js` (Termux) and `/api/*` (Vercel) so live Binance data works reliably even behind strict ISP networks.

## Run on Termux (Android)
```bash
pkg update && pkg upgrade -y
pkg install nodejs git unzip -y
cd crypto-anlais-pro-v2
bash start.sh
```
Open **`http://localhost:3000`** in Chrome on your phone.

## Push to GitHub & Deploy to Vercel
```bash
git init
git branch -M main
git add .
git commit -m "Initial commit: CryptoAnlais Pro v2"
git remote add origin https://github.com/YOUR_USERNAME/crypto-anlais-pro.git
git push -u origin main
```
Then go to [vercel.com](https://vercel.com) → **Add New Project** → Import your GitHub repository → Click **Deploy**.
