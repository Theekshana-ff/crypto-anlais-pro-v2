# CryptoAnlais Pro v2.5

Mobile-first crypto technical analysis app (Home dashboard + 10 analysis pages + scanner + backtester).
Runs on Termux (Android), any machine with Node 18+, and Vercel.

## Run locally / Termux
```bash
node server.js            # http://127.0.0.1:3000 (this device only)
HOST=0.0.0.0 node server.js   # share on your Wi-Fi network
npm test                  # audit suite
```
`server.js` reuses the exact `api/*.js` handlers that Vercel runs, so local and deployed behaviour match.
Set `TRUST_PROXY=1` only if you run behind your own reverse proxy.

## v2.5 changes

**Signal Reliability (new, `public/js/reliability.js`)**
- The Backtester now grades the SMC signal: `?` UNPROVEN, `F` NEGATIVE EDGE, `D` WEAK, `C` MIXED, `B` PROMISING. There is deliberately no A grade, because the backtest approximates higher-timeframe bias from a single timeframe.
- Uses Wilson 95% win-rate range, 95% range of average R, break-even win rate, a cost stress test (fees and slippage doubled), out-of-sample check on the last 30% of data, dependence on the top 3 trades, drawdown and data freshness.
- Fewer than 10 trades = NO EVIDENCE, fewer than 30 = UNPROVEN. Small samples are never shown as good news.
- The SMC page shows the stored grade next to the trade setup (valid 24 h per coin and timeframe) or asks you to run the Backtester once. Win-rate colouring against 50% was removed because it is misleading without the break-even rate.

**Reliability and security**
- Coin tagging in news uses whole words ("Canada" no longer tags ADA, "solution" no longer tags SOL).
- `api/klines.js` works inside an 8.5 s budget (Vercel kills functions near 10 s) and skips geo-blocked hosts (403/451) immediately.
- Storage access is guarded: blocked localStorage can no longer blank the app. The saved pair is validated.
- CSP no longer allows inline scripts (image fallbacks use a delegated listener).
- Rate limiter ignores `X-Forwarded-For` unless `TRUST_PROXY=1`; the server binds to 127.0.0.1 by default.
- Missing assets return a real 404 (server and `vercel.json`) instead of the app shell.
- PNG icons (192/512) for Android install, pinch-zoom re-enabled, versions unified, Node >= 18.

Educational analysis only. Not financial advice.

---
සිංහලෙන් කෙටියෙන්: Backtester එක දැන් signal එකට "විශ්වාසනීයත්ව ශ්‍රේණියක්" දෙනවා. Trades 30ට අඩු නම් "UNPROVEN" ලෙස පෙන්වනවා. SMC පිටුවේ trade setup එක ළඟම ඒ ශ්‍රේණිය පෙනෙනවා. ඒ සඳහා Backtester එක coin/timeframe එකකට වරක් විවෘත කළ යුතුයි.
