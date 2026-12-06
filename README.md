# CryptoAnlais Pro v2.7

Mobile-first crypto technical analysis app (Home dashboard + 10 analysis pages + Multi-Timeframe Bias + scanner + backtester).
Runs on Termux (Android), any machine with Node 18+, and Vercel.

## Run locally / Termux
```bash
node server.js            # http://127.0.0.1:3000 (this device only)
HOST=0.0.0.0 node server.js   # share on your Wi-Fi network
npm test                  # audit suite
```
`server.js` reuses the exact `api/*.js` handlers that Vercel runs, so local and deployed behaviour match.
Set `TRUST_PROXY=1` only if you run behind your own reverse proxy.

## v2.7 changes

**Multi-Timeframe Bias page redesigned (route `#mtf`)**
- Manual timeframes: chips 5m, 15m, 30m, 1H, 2H, 4H, 6H, 12H, 1D, 3D, 1W (2 to 8 at once), applied with the **Analyze** button. The choice is remembered.
- Presets: *Short Term* (15m/30m/1H/4H and 2 more) and *Swing Trade* (1H/4H/12H/1D and 2 more). Picking one runs it at once.
- **Final MTF Bias** card with a Confidence bar. Confidence = share of the usable weight that agrees with the final bias (alignment, not a win probability). It is empty when the data is not reliable.
- **Timeframe Analysis Results**: Bias and Strength (0% bearish, 50% neutral, 100% bullish) per timeframe. Tap a row to make it the chart / insights timeframe.
- Market chart, **SMC & ICT Insights** (BOS, CHoCH, FVG, Order Blocks, Liquidity) for that timeframe, **Market Summary** (trend, dominant TF, counter trend, risk level) and **Trading Suggestion**.
  Entry / SL / TP numbers come only from the SMC setup engine and only when its direction matches the MTF bias; otherwise the card says why there are no levels.
- **Analysis History** (last 30, stored on the device, "View All").
- Weights for the new timeframes sit on the same scale as the old ones (5m = 10 ... 1D = 30). The longer half of the selected timeframes is the "higher" group.
- Existing method picker, Method x Timeframe matrix and Data check stay.

**Links from the coin lists**
- Home (🧭 button under the top coins) and Market Scanner (🧭 per row) open the MTF page for that coin with the timeframe selected there. The timeframe is added to the selection if missing and becomes the chart timeframe.
- Shareable link format: `#mtf?pair=ETHUSDT&tf=1H,4H,12H,1D&focus=4H`.

**Data layer**: 30m, 2H, 6H, 12H, 3D and 1W added to `api.js` and `api/klines.js`. 70+ new audit assertions.

---
සිංහලෙන් කෙටියෙන්: MTF පිටුවේ timeframe chips (5m–1W) අතින් තෝරලා Analyze කරන්න පුළුවන්. Preset 2ක් තියෙනවා. Home / Scanner එකේ coin එකට ඇති 🧭 බොත්තමෙන් එම timeframe එකත් සමඟ MTF පිටුව විවෘත වෙනවා.

## v2.6 changes

**Multi-Timeframe Bias (new page, menu: "Multi-Timeframe Bias", route `#mtf`, `public/js/mtf.js`)**
- Opens as its own page from the menu. It has the coin search bar and a trading-method picker.
- Methods: All methods (matrix), SMC, ICT, Fibonacci, EMA Trend, Ichimoku, RSI, MACD, Bollinger, VPVR/VWAP.
- Each method gives a bias (Bullish / Bearish / Neutral / Unavailable) on 1D, 4H, 1H, 15m and 5m, plus a weighted verdict
  (weights 30 / 25 / 20 / 15 / 10). "Strong" needs a net of 70% and the 1D/4H group agreeing.
- Trust rules: only live, non-stale, closed-candle data is used. Simulated, stale or too-short timeframes are shown as `×` and are never
  counted as Bullish or Bearish. Each method also has its own minimum history (EMA200 = 200 candles, Ichimoku = 78 ...).
  Fewer than 3 usable timeframes or under 60% of the weight = "Not enough reliable data" with no direction. A 1D/4H vs 1H/15m/5m
  disagreement is reported as a conflict. A "Data check" table shows status, candle count, last close age and source per timeframe.
- Bias describes the current state of price. It is not a prediction and not a win probability. Patterns and Zones are not included
  because they are event/level based and do not give a directional bias.
- 40+ new audit assertions in `tests/audit-test.mjs` (data gate, coverage, conflict, strong-alignment rules, page rendering).

---
සිංහලෙන් කෙටියෙන්: Menu එකේ "Multi-Timeframe Bias" අලුත් පිටුවක් විවෘත වෙනවා. Coin එක search කරලා, method එකක් (SMC, ICT, Fibonacci, EMA, Ichimoku, RSI, MACD, Bollinger, VPVR) හෝ "All methods" තෝරද්දී 1D·4H·1H·15m·5m සියල්ලේ bias පෙනෙනවා. Live නොවන / stale / දත්ත මදි timeframe එකක් bias එකට ගන්නේ නැහැ (× ලෙස පෙන්වනවා).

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
