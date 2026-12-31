# CryptoAnlais Pro v2.89.0

## v2.89.0

- 📤 **Photo** under every chart: a picture of the chart as it stands, with the coin, timeframe, price and time. It is made on the device and goes to the share sheet of the phone; where there is none it is saved. Chart Analysis opens its own image sheet.
- 🔊 **Listen** under every candle chart: the idea of the chart read aloud and written below. It uses the Sinhala voice of the phone, or simple English when there is none.
- 📏 **Today's distance** (a switch, off by default): how much of the usual day (average of 14 days) the coin has gone since 5:30 AM in Sri Lanka.
- 🔗 **Linked Coins** (`#linked`): which of the 20 coins move together over 30 days, and how many separate trades the picked coins really are.
- 🌅 **The day at a glance** on top of Home: BTC, the three biggest moves, Fed / CPI / jobs days, and the open 4H signals. It can be folded.
- Measured on 20 coins over 4 years. A day that had gone 80 to 120 % of its usual distance went further the same day in 61 % of 24,279 cases, so a full bar does not mean that price stops. Two coins linked at 0.80 or more over 30 days were still at 0.70 or more over the next 30 in 77 % of 1,683 cases. None of this is an Entry; the 4H rule and Telegram did not change.

## v2.88.0

Three new switches under the 🎯 Levels and 🎓 Learn buttons, on every candle chart. With the buttons off the charts are as before.

- 🔍 **What happened?** (Learn): tap a candle. It says how big it was, what BTC did at the same time (ETH on a BTC chart), its volume, the high or low it broke or only touched, a Fed or CPI release inside it, and what the next five candles did. These are things that happened together, not a proven cause.
- 🕰 **Like before** (Learn): the last 24 closes are compared with the last 1,000 candles of the coin. Up to ten stretches with the same shape are drawn with what came in the 12 candles after them, and counted. With fewer than four it says that nothing can be said.
- ✕ **Failed breakouts** (Levels): price went past an earlier high or low and closed back within three candles.
- Measured on 4H candles of 20 coins over 4 years. After a failed breakout price went the other way first in 49.0 % of 11,905 cases (chance: 50 %). The side that most look-alikes took was right in 53.6 % of 1,914 cases. Neither is a reason for a trade, and the page says so. The tested 4H rule and the Telegram signals did not change.

## v2.87.2

Faults found in the files that were left (styles, hours, helpers of the MTF page, shared page parts) and in the drawing tools. No new features; the 4H rule and the Telegram signals are the same.

- **Price alerts and messages were hidden behind a full screen chart.** They are now on top of it.
- **SMC, Premium / discount bar**: the green OTE stripe was drawn at 11-28% of the range; the prices written under it were right (21-38%). The stripe now matches them.
- **Buttons of Order Flow, Macro, Options, Quants, Home tabs and the copy button** had lost their font, size or weight because of an invalid style line. They now look as designed.
- **Dark mode**: white words on light blue buttons ("Set Alert" and others) are readable. Light mode: the "Perp / Bybit" mark in the coin search is readable.
- **Chart Analysis**: "Rotated rect" and "Double curve" ignored the third point; a double click at the end of a path left the last point twice; the line called "Session VWAP" is the VWAP of the last 120 candles and is now named so.

## v2.87.1

Faults found while reading the code line by line. No new features; the 4H rule and the Telegram signals are the same.

- **Charts on small timeframes** (Zones, Patterns, MA, Ichimoku, RSI, MACD, Bollinger, VPVR, Fibonacci and the theory pages): the space above and below was a fixed share of the price, which squeezed the candles flat on 5m and 15m. It now follows the range on the screen. Dark-mode labels on these charts are easier to read.
- **Quants**: a pair with a hole in its price history stopped the page. It shows the part that is there.
- **Order Flow, open interest change**: every reading was drawn one candle late, and so were its alerts. Replay started again with the button labels of the last replay.
- **Backtester**: when there were too few 1D / 4H candles it still said that real ones were used. It now says so, and the grade is capped at B.
- **Crypto Zones** said "between the zones" even with the price inside one.
- 💡 price tags at the bottom edge of the small charts stay inside the picture; the Macro page takes Fed dates from the shared list; very small prices in the AI plan are no longer shown as 4.2e-7; a fired price alert no longer redraws the Home page while you type.

## v2.87.0

- ⛶ **Full screen on every chart**, with a clear **← Back** button. The phone's own Back and Esc close it too, and the page is where it was. It stays open when new prices come in.
- In full screen the 💡 🎯 🎓 buttons stay under the chart, the zoom and pan buttons of the page are on top, and a tapped zone tells its story over the chart. RSI, MACD and the pages with a second panel give the extra room to the candles.
- **Order Flow: indicators without leaving full screen.** A row under the chart turns them on and off; ☰ opens the whole list in the lower part of the screen while the chart stays in sight.
- Fixed: on phones the full screen button of Order Flow had been hidden since v2.85.0.
- The 💡 button is now called "Idea" so that all four buttons fit in one line on a phone.

## v2.86.0

Two new buttons beside 💡 on every candle chart. Both are off until they are turned on; with them off every chart is as before.

- 🎯 **Levels**, each part with its own switch: A / B zones (C, one reason only, stays hidden unless its switch is on), zones of two bigger timeframes, Breaker Blocks and Inverse FVGs, and triangles / wedges / flags with the price where they break. A zone outside the picture is named at the edge with its price.
- 🎓 **Learn**: a replay under the chart that goes candle by candle and says what just formed and why, and a short story of any coloured zone that is tapped.
- Order Flow and Chart Analysis have the same two buttons in their own tool rows.
- Measured on 4H candles of 20 coins over 4 years. How often price turned at the zone before it went through, against pure chance: A 40.6 % / 44.9 %, B 39.6 % / 42.4 %, C 27.4 % / 29.1 %, Breaker Block 44.7 % / 45.4 %, Inverse FVG 40.8 % / 40.5 %. Broken patterns: 127 cases, 50.4 % went on, too few to say anything. So these are for reading a chart, not a reason for a trade; the page says so. The tested 4H rule and the Telegram signals did not change.

## v2.85.1

- Chart Idea: the names of the lows had the wrong colour (HL red, LL green). HH and HL are green now, LH and LL red.
- An idea waits for the bigger timeframe before it is shown. Before, it could appear and change a second later. When that timeframe does not answer, the idea comes without it and is asked again after 30 seconds instead of 5 minutes.
- No idea is drawn on old saved candles (stale data), only on live ones.
- The 💡 button keeps the keyboard focus, and pages that were left no longer stay in memory.
- Prices of 100,000 and more fit the scale beside the chart (without decimals there; exact everywhere else).

## v2.85.0: Chart Idea

- **Chart Idea** (`#chart-idea`, `idea.js`): one chart with the whole story: trend (HH / HL / LH / LL, BOS, CHoCH), the prices that matter (highs and lows still unbroken, open FVGs, order blocks, the level broken last, also from the bigger timeframe), the road price may take next, and the price that proves the idea wrong. The same in words under the chart. Buttons build it up step by step or show the idea of 20 to 110 candles ago beside what really happened.
- **💡 button on every candle chart** (`ideaview.js`): home, all method and theory pages, Order Flow, Multi-Timeframe, Chart Analysis, Supertrend, harmonic, divergence, funding, market strength, Fear & Greed. One switch for all, off by default, remembered on the device. Off, the charts are drawn exactly as before.
- Measured on 20 coins, 4H, 2023-2026 (4,379 ideas with a side that were decided): 61.6% reached the first price before the wrong price. A random walk with the same distances gives 60.5%. So it helps to read the chart and is not an Entry; the tested 4H card, Telegram and the backtests are unchanged.
- Closed candles only, always the last 300, so every page shows the same idea for a coin and timeframe. No idea is drawn on candles that are not live.

## v2.84.1

- Macro: FRED refuses the site's server, so CPI and jobs were missing. They now come from the Bureau of Labor Statistics (one request for three series), then FRED, then a copy that ships with the site (`lib/macro-saved.json`, its date is shown).
- Prices are written to the last digit the exchange quotes. Before, 25 of the 100 busiest futures lost their last digit on screen (HOME 0.014978 was shown as 0.0150), and BTC above 100,000 would have been shown as 1.0500e+5 on the MTF page. The calculations always used the full price. Telegram messages had the same fault for prices above 1,000.
- Harmonic patterns: a swing now starts at the turn itself. Before, 13 of 1,552 swings missed the real high or low. Measured again on four years: 118 patterns, 50.8%, -0.02R at 1R (119, 51.3% before the change; the 106 in v2.81.0 came from a stricter test).
- When BLS or FRED does not answer, the server waits 30 minutes before asking again.

## v2.84.0: Option Flow, Macro, Quants

- **Option Flow** (`#options`, BTC and ETH): open interest by strike, put / call ratio, max pain, gamma exposure and its flip price, expected move, unusual volume, biggest trades, every expiry. Deribit, then OKX. Gamma assumes that market makers hold the calls and sold the puts: an estimate. Not tested on past trades (no free history).
- **Macro** (`#macro`): Fed rate, CPI, jobs, unemployment for 36 months, ECB, US 10-year, next CPI / NFP / FOMC in Sri Lanka time, and what BTC did after past FOMC days. FRED, then the New York Fed for the rate. The list that holds signals back (`events.js`) is unchanged.
- **Quants** (`#quants`): pairs (statistical arbitrage), a small machine-learning model, live spread against the fee (why HFT is not for a website), and links to the backtester.
- Measured on 20 coins, 4H, 2023-2026. Pairs (30-day z-score, enter at 2, leave at 0, stop at 4, correlation above 0.75, 0.3% costs): +0.73% a trade in 2023-24, -0.58% in 2025-26, so it gives no Entry. Machine learning, fitted on 2023-24 and measured on 2025-26: direction of the next 24 h 50.5% right (a coin toss, not shown); size of the next 24 h against the coin's usual 67% right ("same as yesterday" 62.5%).
- New function `api/deep.js` (11 of 12). The signal rule and Telegram did not change.

## v2.83.1

- Lessons: turning the phone (or prices arriving) no longer wipes the answer and the slider values.

## v2.83.0: lessons for beginners

- New page `#learn`: twelve short lessons in simple Sinhala (candles, timeframes, trend, support / resistance, volume and EMA, long / short, Entry / SL / TP, R:R, risk, leverage, common mistakes, how to read the 4H signal). Each has a picture or sliders to try, and one question.
- Finished lessons are kept on the device. Works without live data. Opened from the menu and from Home.

## v2.82.2: every file read again, faults fixed

- SMC Top-Down: previous day high / low (PDH / PDL) was one day old on 1D candles and for the first candle after 00:00 UTC. It is also left out when that day is not fully loaded.
- BTC correlation: candles are paired by time. When one list ended one candle earlier than the other, the number was wrong.
- AI analysis: London / New York kill zones move 1 hour during US daylight saving, the same as on the pages.
- Chart Analysis: a falling measure or info line shows the minus sign, Undo needs no extra press after only selecting a drawing, and the chart names the exchange its candles came from (Bybit / OKX when Binance does not answer). Page footers too.
- Home: 24h high / low without a live ticker used the last 24 candles on every timeframe, now the last 24 hours.
- "How long ago" on 5m and 15m shows minutes instead of "1 hour".
- Wording that was the wrong way round for shorts (Fibonacci plan, AI plan status).

## v2.82.1: faults found in a full scan

- Order Flow was rebuilt every 45 seconds (and when the phone was turned): the tape, replay and backtest were lost and alerts were sent again. It now keeps running and reconnects by itself when the live line goes silent.
- "4H setup" button on Order Flow did nothing: the security policy blocks inline handlers.
- SHIB had no live Order Flow and its trade card and funding skipped Bybit: Bybit calls it SHIB1000USDT.
- When open interest was not available, Order Flow asked for it twice a second. Now once a minute.
- Order Flow Telegram alerts: one key level message per side and candle, not one per price.
- Order Flow "AI" button works when the site has an AI access code.
- A price alert is sent to Telegram from any page; before, the Home page had to be opened first.
- Market Heatmap no longer blinks every 45 seconds.
- Home asked the server for the Telegram status at every redraw when no answer came. Now once a minute.

The 4H trade rule is unchanged.

## v2.82.0: four more pages

New under Analysis Methods: Market Heatmap, Funding + Open Interest, Divergence Finder, Best Time (`public/js/m5more.js`, `lib/futures-history.js`, `public/js/hours.js`). None gives an Entry of its own and the 4H rule is unchanged.

Tested on 20 coins, 2023 to Nov 2026, after 0.15% costs:

| | Trades | Win | Average |
|---|---|---|---|
| all 4H breakouts | 3,456 | 52.9% | +0.025R |
| RSI divergence alone (next open, stop past the swing + 0.5 ATR, 1R target) | 1,382 | 48.4% | -0.063R |
| breakout with 8-hour funding above 0.02% on the trade's side | 321 | 45.8% | -0.108R |
| breakout at the 9:30 PM close (Sri Lanka) | 897 | 57.7% | +0.119R |
| breakout at the 9:30 AM close | 595 | 48.7% | -0.056R |

On the best signals (3 of 3 with the star) funding made no clear difference. Open interest and the long / short ratio were known for ten coins only; the ratio looked useful until long and short trades were compared separately. The 9:30 PM result holds in both halves of the data, but many splits were tried, so it is shown and not used. How much the coins move by hour is stable between the two halves (correlation 0.95).


## v2.81.1: pages keep working when the exchanges are blocked

Order Flow, Signal Results, Market Strength, Coin Ranking and Fear & Greed asked Bybit / Binance straight from the browser and stayed empty on networks that block them. They now fall back to the site's own `/api/klines`. Order Flow then shows candles only (no tape or order book), refreshes every 15 seconds and returns to Bybit by itself. The scanner says "wait for the 4H close" when the running candle is already beyond the breakout level.

## v2.81.0: five method pages

New under Analysis Methods, each with its own chart: Market Strength, Coin Ranking, Fear & Greed + BTC, Supertrend, Harmonic Patterns (`public/js/methods5.js` holds the readings, `public/js/m5pages.js` the pages). They give no Entry of their own. The Order Flow card and the Telegram message have one more line: is the whole market on the trade's side?

Each method was tried on the best breakout trades (3 of 3 steps with the star; 20 coins, 2023 to Nov 2026, after 0.15% costs):

| Kept only when | Trades | Win | Average |
|---|---|---|---|
| no extra method | 605 | 57.7% | +0.134R |
| market on the same side (more than half of the 20 coins and BTC across EMA 200) | 566 | 58.8% | +0.157R |
| coin in the stronger / weaker half over 14 days | 457 | 57.1% | +0.125R |
| Fear & Greed on the trade's side | 225 | 57.8% | +0.135R |
| BTC lagging altcoins for longs, leading for shorts | 412 | 55.3% | +0.090R |
| Supertrend (10, 3) on the trade's side | 603 | 57.7% | +0.134R |

Only the market line helped, by removing 39 trades (41.0%, -0.21R). Fifteen variants were tried and 39 trades are few, so it is a warning and not a filter. On all 3,456 breakouts it made no difference (+0.027R against +0.025R). Harmonic patterns appeared 106 times in four years (53.8%, +0.06R at 1R): too few to judge.

Fear & Greed: the page uses the index of alternative.me through `api/fng.js` (no key). The test used the [Maketo Fear & Greed Index](https://maketo.com/fear-greed) (CC BY 4.0), whose older values were worked out afterwards.


## v2.80.0: three steps on the Order Flow entry

The 4H breakout entry now shows three checks, read at the close of the signal candle (`public/js/of-setup.js`): 1. direction (8 of the last 12 closes outside the older value area), 2. key level (close outside the current value area), 3. delta (market buyers or sellers lead on the trade's side). The Telegram message has the same line. Entry, SL and TP are unchanged.

Replay on Binance futures 4H candles with real taker volume, 20 coins, 2023 to Nov 2026, after 0.15% costs:

| Breakout trades | Trades | Win | Average |
|---|---|---|---|
| all | 3456 | 52.9% | +0.025R |
| 3 of 3 with the star | 605 | 57.7% | +0.134R (2023-24 +0.139R, 2025-26 +0.128R) |
| all others | 2851 | 51.9% | +0.00R |

The filter was chosen on ten coins and then checked on ten others (3 of 3 with the star: 261 trades, 57.5%, +0.14R); spot volume, the fallback source, gives 57.6%. Past results, not a promise.

Tried and left out, because they lost after costs: entries at value area edges, low volume nodes and delta nodes with absorption, trapped traders or exhaustion (1H and 4H, 12 versions, and 4 with 4H levels and 1H entries), and previous-day POC / LVN levels with absorption and a delta flip (15m: about 24,600 trades in the loosest version, -0.14R to -0.20R; 1H: -0.003R to -0.146R).

## v2.79.0: full site check

- Volume Profile: each candle's volume is spread over its own range (it was all put at one price). Against 1h candles the POC is within one row in 91% of 896 windows, before 68%. The volume tools on Chart Analysis work the same way.
- Equal highs / lows that price already traded through are no longer shown (62% of the old ones). The liquidity rows on SMC show the price and the status of the same level.
- EMA 200 has enough run-up on Home, Scanner table, Dow, MTF Pro, coin scan and the AI data: 600 candles (coin scan 500). With 210 it was on the wrong side of price in 5.9% of cases, with 600 in 0.4%.
- The risk calculator on SMC uses the same maths as the others (fees, maintenance margin) and warns when liquidation comes before the stop.
- The phone's Back button goes to the previous page.
- Dark theme: level names are readable. Indicator pages say which closed price the % are measured from. CPI dates up to April 2027.
- Auction Market plan re-measured: 12,144 trades, 38.1%, -0.046R. The tested 4H rule and Telegram are unchanged.

## v2.78.0: detections checked

Checked on 1410 moments of real 4H candles (10 coins), each against a separate rule; `tests/detection-test.mjs` keeps checking them.

- SMC / ICT: order blocks and FVGs start at their own candle, BOS / CHoCH lines run from the broken swing to the candle that broke it, green up and red down (they were drawn at fixed places). Filled gaps and broken blocks are no longer drawn. A level that price already closed through does not count as a liquidity sweep (42% of the old ones), also on the Multi-Timeframe page.
- Elliott: waves are numbered only when the count keeps the basic rules. 97% of the old counts broke one. Otherwise the page says there is no clear count and gives no direction.
- Wyckoff: the range is taken from the candles before the last 12, so a Spring / UTAD is no longer measured against itself, and the newest event decides.
- MSNR: a zone that price closed through flips; RBS / SBR is written only on a real flip.
- Patterns: double top, evening star, hanging man and inverted hammer added; hammer and shooting star need the right move before them; double tops / bottoms need a real swing (1.5 ATR) between the two and a move into them.
- Zones: a zone not yet broken comes first and starts at its own candle.
- Own plans of the changed pages, 10 coins, 2023 to 2026: Wyckoff -0.10R, Elliott -0.05R (1150 trades instead of 13,498), MSNR -0.06R. Still losing: correct labels are for reading the chart, not a signal. The tested 4H rule and Telegram are unchanged.

## v2.77.0: chart accuracy

- EMA 200 on the Moving Averages and Chart Analysis pages now gets 1000 candles of run-up. With 250 it was 1.4% off on average (4H, 10 coins, 2023 to 2026) and on the wrong side of price in 5% of cases. RSI, MACD, Bollinger, EMA 20 / 50 were checked against a separate calculation and match.
- Ichimoku: the cloud is drawn ahead of price, and sits where TradingView puts it (it was one candle late).
- The indicator charts show the running candle and its price at the right edge. Signals and indicators still use closed candles only.
- RSI divergence circles and the Bollinger squeeze box stay on their own candles when the chart is zoomed or moved.
- Fibonacci: the start of the move is 1 and its end is 0, the same scale as 0.382 to 0.786.

## v2.76.0: the chart in Telegram

- A new Entry message comes with a picture: 72 4H candles, volume, the Entry / SL / TP lines, the 8-day level that was broken and the signal candle. Same trade as the card on the Order Flow page.
- `scripts/signal-chart.mjs` draws it with the Chrome that GitHub's runners already have. If that fails, the same text is sent without a picture. "Run workflow" sends the status with a BTC chart, to check that pictures work.

## v2.75.0: signals on 20 coins

- Telegram, the 4H scanner and the Signal Results page now follow 20 coins instead of 10. New: ZEC, NEAR, UNI, BCH, FIL, AAVE, DOT, CRV, INJ, ZIL, chosen by trading volume and history before their results were seen. The check still runs every 15 minutes.
- Test of the unchanged rule on the new ten, 2023 to Nov 2026, 0.15% cost: 2200 trades, 52.1% win, +0.02R each; with ⭐ 1011 trades, 53.3%, +0.05R; without ⭐ 1189 trades, 51.1%, 0.00R. Weaker than the first ten and not clearly above zero, so cards and messages show each coin group's own numbers.
- Expect about 3 signals a day instead of 1.7, still none on about one day in three.
- The scanner looks at 30 coins (20 tested, the rest by volume).

## v2.74.1: AI test plans in Telegram

- LONG and SHORT plans of the daily AI test are sent to Telegram, marked as a test, and again when TP1 or SL is hit or the entry never filled. WAIT stays silent.

## v2.74.0: measured analysis

- Confluence score tested on 10 coins (2023 to Nov 2026, 1H and 4H, 47,000 moments, without the 15m / 5m confirmation): price went the way of the score 43 to 50% of the time, no better than a coin flip. The Home page now says so next to it, shows how many of the 6 parts agree instead of a percentage, and tells the AI not to use it as a reason to enter.
- New page "Signal Results": the 4H signals of the last ~4 months, with and without ⭐, recomputed from live candles. Trades after 25 Dec 2026 are counted separately, they are the only fair test of the ⭐.
- AI plan test: with the repository secret `SITE_URL` set (and the secret `SITE_AI_CODE` if the site has an access code), the Telegram job asks the site for one Day plan a day for BTC, ETH and SOL, follows it to TP1 or SL and adds the result to the weekly report.
- Futures data: when Binance refuses the server, Bybit and then OKX are asked, for the AI plan too.

## v2.73.0: ⭐ Strong signals

- A 4H setup gets a ⭐ when the breakout candle has more than 2x volume and EMA50 is on the same side of EMA200 as the trade. Shown on the trade card, first in the scanner, and in Telegram, which keeps separate records with and without ⭐.
- Test, 10 coins, 2023 to Nov 2026, 0.15% cost, one trade per coin at a time: ⭐ 1144 trades, 56.6% win, +0.10R each; without ⭐ 1159 trades, 52.4%, +0.01R. The ⭐ was picked after looking at about 40 variants on the same data, so expect less from new trades. Not proven.

## v2.72.1: a losing AI plan says so at the top

- When the 10,000 replays lose after fees, a red "do not take this trade" box stands above LONG / SHORT, and the copied plan says it too.
- Plan history: date and result no longer touch. Sinhala answers are told to use only Sinhala and English letters.

## v2.72.0: every AI trade plan is replayed 10,000 times

- AI page, Trade plan: after the AI gives Entry, SL and TP, the server builds 10,000 possible futures from the coin's own recent candles and shows how often TP1 came first, SL came first, or neither. Idea: `trader-timemachine` of [day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) (MIT), written again for crypto (`lib/ai-sim.js`).
- Checked on 1h candles of 10 coins, 2023 to Nov 2026: for random plans the shown odds are close to what happened (TP 36.3% shown, 35.8% real). They do not pick winners: plans with better odds did not earn more.
- Free AI: the preset Gemini and Groq models were shut down in 2026 and are replaced (`gemini-3.6-flash`, `openai/gpt-oss-120b`). Set `AI_KEY_GEMINI` or `AI_KEY_GROQ`; another model: `AI_MODEL_GEMINI`, `AI_MODEL_GROQ`.
- Claude: room for its thinking, so an answer is no longer cut off. To use Claude first: `AI_KEY_ANTHROPIC` and `AI_PROVIDER=anthropic`.

## v2.71.3: scan always answers, new versions load by themselves

- Multi-Timeframe Scan uses the coin list of the app (three sources) instead of one request of its own.
- Both Scan buttons react at once, and the result shows the time with seconds, also when the answer comes from memory.
- A page that was left open loads a new version by itself (not while typing, or on the AI and Chart Analysis pages until they are left in the background).

## v2.71.2: nothing waits forever

- Every request has a time limit (futures data, Order Flow, AI, Telegram test, plan history). Before, one that never answered left the page or button waiting.
- A source that timed out is not asked a second time: the next one is tried at once.
- Both scans of the Scanner page skip a slow coin, show their progress, and keep the scroll position. A scan without any answer keeps the earlier list for 15 minutes.
- AI page: an answer that arrives after leaving and reopening the page is shown (it stayed on "AI is thinking...").
- Tapping a timeframe marks it at once, and a thin line on top shows that data is loading.

## v2.71.1: Multi-Timeframe coin scan fixed

- One slow coin no longer freezes the scan at 0/38: six coins load at a time, each has 10 seconds, the whole scan 40.
- The result is shown also when a preset or another coin was tapped during the scan. The Scan button shows that it is working, and the note shows the time of the result.

## Telegram signals, 24 hours (server side)

- `.github/workflows/telegram-signals.yml` runs `scripts/telegram-signals.mjs` about every 15 minutes on GitHub, so the site does not have to be open. Same rule and code as the trade card, only for the ten tested coins. Messages: new signal (Entry, SL, TP, size for $100), its TP / SL / time-out result, and a summary every Monday with the running record.
- Setup: repository Settings, Secrets and variables, Actions, New repository secret: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Then Actions, Telegram signals, Run workflow: a status message must arrive.
- If the GitHub schedule does not start: any outside timer can send `POST /repos/<owner>/<repo>/actions/workflows/telegram-signals.yml/dispatches` with `{"ref":"main","inputs":{"quiet":"true"}}` and a fine-grained token for this repository only (Actions: read and write).
- Limits: GitHub can start a run late or skip one. A signal that can no longer be entered is not sent. GitHub pauses scheduled workflows in a public repository after 60 days without a commit (press Enable on the Actions page). Prices are Bybit perpetual, or Binance spot when Bybit refuses the server's country, so a signal can sometimes differ from the site.

## v2.71.0: one tested trade plan on every page, setup scanner

- Every page shows the same trade card for the open coin: LONG / SHORT / WAIT, Entry, SL, TP, result after fees, position size from your balance and risk %, and a copy button. It is the 4H breakout rule of the Order Flow page, on closed candles. Levels never move; after two candles or 0.25R away from the entry it says "too late".
- Why one rule: each theory page's own Entry / SL / TP was tested on 10 coins (Binance futures 4H, 2023 to Nov 2026, 0.15% costs, one check every 24 h). All ten lost: win 30-40%, -0.02R to -0.10R per trade. They stay as folded "idea" levels with their result next to them. The breakout rule: 2297 trades, 54% wins, +0.05R. Using the methods as a filter on it did not help in both halves of the data, so no filter was added. **Still not proven profitable**; funding is not included.
- Not tested: the plans of the MTF, SMC / ICT and AI pages (marked as ideas), and coins other than the ten (marked in the scanner).
- Scanner: looks for the 4H setup on 24 coins (the ten tested ones plus the biggest by volume), sorted by "enter now", then nearest to a breakout.
- Multi-Timeframe and Chart Analysis have the same header, coin bar and timeframe control as the other pages. Dark mode: chart labels on SMC and Zones are readable.

## v2.70.0: new mobile design (appearance only, no signal or calculation changed)

- Bottom navigation on phones: Home, Chart, Scanner, Order Flow, Menu.
- One header, coin / price row and timeframe control on every page. The bell opens price alerts, the star adds the coin to the watchlist.
- Home: chart edge to edge, one-line market verdict, coin list with a real 24h line and a Watchlist tab. The other sections fold out.
- SMC / ICT: the status and its reason come first, then the five timeframes; details fold out.
- Order Flow: indicators moved behind one button, ENTRY / SL / TP labels stand beside the price axis, trade card directly under the chart. The chart now follows the Light / Dark theme.

## v2.69.0: full project scan, faults fixed

- Order Flow: the help button of the base indicators no longer crashes; every indicator has a help text.
- Phone width: MTF, AI Analyst and Patterns pages no longer scroll sideways.
- Changing the timeframe also moves the candle-close refresh to it. What you type in a box is not wiped by a refresh.
- Scanner: higher and lower timeframes are now used, so SMC setups can show (before, none ever could). No mixed timeframes, no simulated candles.
- Price alerts on coins that are not open now fire while the app is open.
- Small-price coins (PEPE...): Entry / SL in the risk calculator, MACD values and range text keep enough digits.
- Risk calculator: no position size without a valid Stop Loss.
- Patterns: "Double bottom" only when the two lows are level; the chart marks the candle that really made the pattern.
- MSNR theory: a bearish engulfing candle no longer gives a LONG.
- AI: the 3-analyst result is cleared for a new coin; a repeated "LONG/SHORT/WAIT" list is not counted as a LONG vote; an invalid request does not use up the daily limit.
- JUP and SYRUP were missing from the coin list. Home page no longer waits for the news. Journal: local date, clear error texts, CSV opens with Sinhala text in Excel.
- MTF opens with the timeframe of the button or link that was used. Damaged saved settings no longer break a page.

## v2.68.0: Order Flow entry / SL / TP are locked

- A setup is taken once, at a candle close. Entry, SL and TP then stay fixed (also after a reload) until SL, TP or 60 candles. Before, all three were recalculated from the live price every 2 seconds.
- New rule: 4H close beyond the previous 48 candles with 1.5x volume, SL 2 ATR, TP 2 ATR (R:R 1:1). The old support / resistance rule was removed because it lost money. Other timeframes show no entry.
- New card under the chart: levels, R after fees, "too late to enter" warning, the prices the next close has to break, and a paper-trade record (100 trades and a clearly positive result needed).
- Default risk is 0.25% per trade. Signal record, backtest and size calculator include fees.
- Delta: candles with only part of their tape now use the estimate, and Binance back-fill is scaled to the candle's own volume.

- Chart: ENTRY / SL / TP / price labels no longer cover each other, order book numbers no longer stack, all levels stay in view, wider page on wide screens and in "Desktop site" mode.

Test: 10 coins, Binance futures 4H, 2023 to Nov 2026, 0.15% cost per trade, funding not included: average per trade 2023 +0.03R, 2024 +0.07R, 2025 +0.07R, 2026 +0.04R; all 2297 trades +0.051R, 54% wins, worst drawdown 65R. **Not proven profitable** (monthly t = 1.2; about 2 or more is needed). The entry rule was chosen from 48 variants on 2023-2024 data; the 1:1 target was picked after seeing all years, so its numbers are optimistic. With TP at 2R: 39% wins, +0.085R. With TP at 0.5 ATR: 82% wins, but -0.013R (a loss). The removed rule lost 0.18R per trade on 1H and 0.08R on 4H in 2023-2024.

## v2.67.0: 25 more Order Flow indicators (of-extra.js), presets, search, help, settings, confluence, per-indicator alerts, replay controls, panels, indicator test

## v2.66.0: Indicators menu in the chart toolbar + Order Flow bug fixes

## v2.65.0: saved zones and safe history back-fill

- Order blocks, FVG, equal highs / lows and naked POCs are saved per coin and timeframe. A saved item is dropped if price broke it, or if the page was closed longer than the loaded candles cover.
- History back-fill goes bar by bar, newest first, and marks a bar real only when its whole window arrived. Incomplete bars stay estimates and are not used for stacked imbalance, unfinished auction or naked POC.

## v2.61.0

## v2.61.0: Order Flow concepts auto-detected on the chart, zone lifecycle, touch fixes, real history backfill (nothing removed)

Order Flow only. Added (public/js/of-flow.js, drawn by of-adv.js):
- Stacked imbalance (3+ price rows in a row, 3x ask vs bid one tick below), drawn on the bar.
- Delta divergence (new price high / low that delta did not confirm), with alert.
- CVD trend vs price (confirms, weak, hidden buying) and acceleration.
- Absorption tracking: watching / confirmed; failed absorption is deleted.
- Unfinished auction (high / low with volume on both sides that price has not revisited).
- Naked POC lines from earlier bars, saved on the device and rebuilt on reload.
- Order book spoof filter: walls shown as real (stayed 8 s, never pulled) or spoof-like (pulled when price came close).
- Liquidation cascade alert (3+ same-side liquidations inside 30 s above a size threshold).

Zone lifecycle (of-detect.js): order blocks are dropped when a close goes through them and dimmed "Tested" when only a wick returned; FVG shrinks as it fills and is removed when filled; equal highs / lows are removed once swept.

Chart touch: touch-action none so the page no longer scrolls under your finger; one finger drags in time and price, drag on the price axis scales it, two fingers pinch-zoom without dragging, double tap resets, Shift + wheel moves price. Full screen locks page scroll and redraws on rotation.

History: bars that closed before the page opened are back-filled from /api/trades-history (Binance USDT-M aggTrades, up to 3 h, <= 1H charts). That is a different venue from the live Bybit tape, so sizes differ a little; status is shown.

Fixes (v2.60.0): funding rate 0, stale book after reconnect, malformed WS frames, liquidation shape, timers on leave, partial first bar, duplicate swings, replay plan, signal storage writes, Telegram failure, audio resume.

Honest limits: the live tape only grows while the page is open; Bybit recent trades capped at 1000; back-fill is another venue and 1H or lower only; (est) levels and leverage clusters are estimates; not tested on a real phone or against live exchanges here.

## v2.60.0: Order Flow bug fixes + advanced tools (nothing removed)

Fixed:
- Funding rate showed "-" when the rate was exactly 0 (falsy check). Now shown as 0.0000%.
- After a WebSocket reconnect the old order-book maps were kept, so stale walls stayed on the chart. They are cleared on every connect.
- A malformed WebSocket frame (or one without data) could throw inside onmessage. Now ignored.
- Liquidation feed: the shape of allLiquidation (array or object) is normalised; values are numbers; up to 500 kept for the map.
- Reconnect timers were not cleared when leaving the page. destroyOrderFlow now clears timeouts too.
- Delta: the first tape bar is partial (page opened mid-candle). It is now marked as an estimate instead of "real".
- detect(): the same swing high / low was pushed up to 4 times (once per loop step). Duplicates removed, so support / resistance "x count" is no longer inflated.
- makePlan(): replay passed delta 0 so replay never showed a plan. It now accepts null (skip delta). Also guards risk = 0.
- Signal record: guards for empty candle list, writes to browser storage only when the data changed (was every 2 s), Telegram failure no longer throws.
- Alert sound: AudioContext is resumed when suspended.

Added (public/js/of-adv.js):
- Key levels (absorption, imbalance, tape stacks) drawn on the chart, merged and scored, invalidated when price closes through.
- Liquidation map: real liquidations from Bybit bucketed by price, diamonds on chart, plus clearly-labelled ESTIMATED leverage clusters.
- Session tape stats: total buy / sell, delta, tape POC.
- Backtest of the Order Flow plan on the loaded candles: trades, win rate, net R, max drawdown, expectancy.
- Position size with fees and a leverage warning.
- Alert rules (delta exhaustion, absorption, liquidation burst, key-level touch) sent to sound / Telegram.

Honest limits: the live tape exists only while the page is open; Bybit recent trades are capped at 1000; (est) levels and leverage clusters are estimates; the backtest ignores fees and slippage and uses only the 300 loaded candles.

## v2.56.5: Order Flow line-by-line review + project scan fixes (nothing removed)

Reviewed line by line: `orderflow.js`, `orderflow-engine.js`, `footprint.js`, `of-keychart.js`, `of-liquidity.js`, `of-liqheat.js`, `of-charts.js`, `of-advanced.js`, `api/trades.js`, `api/trades-history.js`, `api/klines.js`. Also read: `server.js`, `sw.js`, `vercel.json`, `api/ai.js`, `api/news.js`, `api/futures.js`, `api/online.js`, `api/tickers.js`, `api/telegram.js`, `lib/global-limits.js`. The other files were checked with the automated tests, a static import / undefined-call check and an import smoke test, not read line by line.

Faults fixed:
- **`/api/trades-history` was not registered in `server.js`.** On the local / Termux server the footprint history (real trades for candles that closed before the page was opened) always answered 404. Vercel was not affected. A new test now fails if any `api/*.js` file is not routed by `server.js`.
- **A broken saved forward-test record could freeze the whole Order Flow page.** A stored row without a valid time made `toISOString()` throw inside the 500 ms tick, so every panel after it stopped updating. Rows without a valid time are now dropped on load and the row renderer is guarded.
- **Liquidation topic no longer shares a subscribe message with trades + order book.** If Bybit rejects an optional topic, trades and the book are not affected.
- **Footprint status text** is built once per tick and passed to the chart (it was appended with `+=` on every tick).
- **Footprint follow mode** no longer swallows the first swipe after you scroll away from the live edge.
- **Footprint estimated bar** with no visible rows no longer calls `Math.max()` on nothing.
- **Liquidation heatmap** removes its `fullscreenchange` listener when the page is left (one listener leaked per visit).
- **Alert sound**: the audio context is resumed if the browser started it suspended.
- **Settings page** (Telegram fields) no longer crashes when browser storage is blocked.
- README title and notes brought up to date; service-worker cache bumped to `v2.56.5-r1`.
- New test: `tests/scan-v256-5-test.mjs` (in `npm test`).

Honest limits (unchanged): the live tape exists only while the page is open; Bybit recent trades are capped at 1000; estimated footprint bars (`·e`) are volume-based estimates; live exchange / Vercel / device behaviour cannot be proven by offline tests.

## v2.55.3: Vercel without Redis works again, Bybit futures fallback (all features retained)

- **Rate limiter no longer takes the whole app down.** In v2.55.2 a Vercel deployment without Upstash Redis answered every `/api/*` call with HTTP 503 (prices, news, trades, futures, AI). Now: Redis not configured -> per-instance in-memory limits (a warning is logged once); Redis configured but failing -> still fail-closed (503) unless `REDIS_FAIL_OPEN=1`. Set `REDIS_REQUIRED=1` to get the old strict behaviour (503 while Redis is missing).
- **`KV_REST_API_URL` / `KV_REST_API_TOKEN`** (the names the Vercel Upstash integration creates) are accepted by the limiter, like the online counter already did.
- **Daily AI quota** uses one atomic Redis script (INCR + EXPIRE together).
- **`/api/futures`** falls back to Bybit (funding, mark price, open interest, long/short ratio) when Binance futures is blocked from the server region (HTTP 451 / 403).
- **`/api/trades`**: spot requests are capped at Bybit's limit of 60 (a larger limit was rejected); `'use strict'` now really applies.
- `.env.example` lists every variable the code reads (Telegram, KV names, REDIS_REQUIRED).
- New tests: `futures-fallback-test.cjs`, and extended `global-limits-test.cjs`.

## v2.55.2: Reliability and Intelligence Rebuild (all existing features retained)

- **Order Flow protective-level correction**: LONG plans now anchor to the nearest valid support below price (highest support below); SHORT plans use the nearest valid resistance above price (lowest resistance above). Added direct regression tests.
- **MTF data-quality gate**: small candle-history gaps remain usable but are disclosed; materially incomplete history (at least 10% missing or 20+ missing candles, when gap metadata confirms gaps) is excluded from timeframe voting. This prevents heavily incomplete histories from silently contributing to the verdict.
- **Independent AI Analysts**: the AI Analyst page now has a Three Independent AI Analysts panel. It calls up to three configured providers independently on the same bounded market snapshot and displays each response, actual completion count, vote tally and consensus. It never invents unavailable analysts. Configure at least three providers and keep `AI_FALLBACK` enabled to get three distinct model/provider calls; otherwise the panel clearly reports fewer completed analysts. Consensus is not a probability or trade guarantee.
- **Hot coin scan coverage**: completed scans now show scanned / total / failed / matches rather than only the number of matches.
- **Service worker cache** bumped to v2.55.2 so updated assets are refreshed.
- New tests: `orderflow-nearest-level-test.mjs` and `mtf-data-quality-v255-test.mjs`.
- **Nothing removed**: existing routes, chart tools, indicators, AI tasks, providers, MTF methods, Order Flow panels, settings and historical features are retained.

## v2.54.2: Order Flow Key Levels - old key levels detected, smaller chart

- **Old key levels now show too.** Before, only zones made while the page was open (live bid / ask) were found; the rest of the chart stayed empty. Now every loaded candle (up to 320) is scanned: heavy volume + long wick = estimated absorption, and big displacement candles = estimated buying / selling imbalance (dashed zones, named "... Key Level (est)"). Live zones still come first and are confirmed from the real tape.
- **Visible-range fix**: zones are now picked from the price range you are looking at. Before, the strongest zones could be far off screen and the chart showed none.
- Looser absorption rules (1.5x volume, 45% wick) and detection starts after 8 candles instead of 20.
- **Chart is shorter**: 330 px on phones (was 430), 400 px on desktop (was 520). Full screen unchanged.
- Test: `tests/keychart-test.mjs` extended (estimated imbalance, visible-range picking).


## v2.54.1: Order Flow timeframes 1m / 5m / 15m / 1H / 4H / 12H / 1D

- The Order Flow page now has **4H, 12H and 1D** besides 1m, 5m, 15m, 1H (`OF_TFS` in `orderflow-engine.js`). Candles, key levels, footprint columns, countdown and the forward-test all follow the chosen timeframe; live bars start on the same UTC candle boundary as the exchange candles.
- **Price grid**: on 4H and longer the tick size is no longer taken from a 4H / 1D candle (that made the footprint far too coarse for a live tape); it is scaled down by the square root of time. 1m to 1H are unchanged.
- **Signal lifetime**: unchanged up to 1H (5 to 30 min). 4H = 4 h, 12H and 1D = 12 h (a 30 min expiry could never reach a 4H-sized stop or target).
- **Countdown** shows `h:mm:ss` above one hour; time labels on 4H carry the date, on 1D they show the date only; the footprint header shows 4H / 12H / 1D.
- The 7 timeframe buttons wrap on narrow phones. Remembered choice (`ca_of_tf`) now accepts all 7.
- Honest limit: the live tape exists only while the page is open, so on 4H / 12H / 1D the older candles are volume-based estimates and only the forming candle has real bid / ask data.
- New `tests/orderflow-tf-test.mjs` (in `npm test`). Nothing was removed.

## v2.54.0: many more coins (Binance + Bybit), wider Multi-Timeframe scan, Bybit-ready Order Flow and AI Analyst

- **Coin list = union of 4 sources** (`api/tickers.js`): Binance spot + Binance futures + Bybit spot + Bybit perpetuals. A coin that is only on Bybit (new listing, perp-only, `1000PEPE` style) now appears in search and the top lists. Binance wins a duplicate; each row carries `src`, and a small **Perp / Bybit** tag shows in the search dropdown for coins that are not on Binance spot. One failing exchange never blocks the others; if everything is down the API still answers 502 (no fake list).
- **Candles** (`api/klines.js`): Binance first, then Bybit spot, then **Bybit perp** (new), then OKX.
- **Multi-Timeframe page, Hot coin picks**: choose how many coins to scan: **Top 40** (24h volume above 20M USDT, as before) / **100** / **250** / **500** (lower volume floors). Bigger pools take longer and thin coins are less reliable (the card says so). Remembered on this device.
- **Order Flow page**: meme coins trade on Bybit as `1000PEPEUSDT` / `SHIB1000USDT`. The page now finds that contract, subscribes to it and converts the tape back (price / multiplier, size x multiplier) so it lines up with the chart. A price sanity check blocks a wrong match. Coins with no perp still show the existing "not on Bybit Perp" banner.
- **AI Analyst data** (`lib/ai-market.js`): candles, price and order book fall back to Bybit spot, then Bybit perp, when the coin is not on Binance spot. Bybit candles carry no taker-buy volume, so those coins simply have no taker delta (nothing is invented).
- Nothing was removed. New tests: `tickers-merge-test`, `perp-map-test`, `ai-bybit-fallback-test` (all in `npm test`). No new environment variables, no CSP change (the browser still talks to your own `/api/*`).
- Honest limit: "every coin in the world" means every USDT pair on Binance or Bybit. Coins that trade only on DEXes or other exchanges are not included.

## v2.53.0: Order Flow Key Levels chart (TradingView style, top of the Order Flow page)

- New card **Order Flow Key Levels** (`public/js/of-keychart.js`) sits at the top of the live Order Flow page: clean candlesticks + volume, last price tag, crosshair with OHLC / delta readout, drag to move, pinch / scroll to zoom, `⏩ Live`, full screen.
- Key levels: **stacked buying / selling imbalance** zones (3+ rows, `5x | 17`), **absorption support / resistance** zones (`48 | 52%`, dashed = estimate from older candles), **volume profile** on the right with **POC / VAH / VAL**, delta circles, iceberg marks, **break & retest** marker, callout labels.
- Locked signal **Entry / SL / TP1 / TP2** lines with R multiples and an Instrument / Side / Open / Closed R box.
- Layer buttons (Imbalance, Absorption, Profile, Delta, Labels, Plan) are remembered on this device.
- Live zones come from the Bybit tape. Candles from before the page was opened have no bid / ask data, so they only give volume-based estimates.
- Nothing was removed. Footprint, Delta + CVD, signal card and every other panel are unchanged. New `tests/keychart-test.mjs` (also in `npm test`).


## v2.52.0: Order Flow footprint rebuilt (live, zoomable, readable)

- **Footprint (Bid × Ask)** is a new interactive chart (`public/js/footprint.js`): every candle column shows `bid × ask` per price row, header Σ volume and Δ delta, bold imbalance numbers (3x), POC box, stacked-imbalance bar, session volume profile (VP) and live order-book bars (DOM) on the right, non-overlapping level tags (Entry / SL / TP / POC / VAH / VAL / VWAP / Last).
- **Zoom and move**: swipe left / right, pinch or `+` / `−`, `Tick auto/×1/×2/×5/×10/×20` price grouping, `Bid×Ask / Delta / Volume` modes, `⏩ Live` follow, `⛶` full screen. Tap a cell or a column header for details.
- Footprint now sits **above** the "බලන්න ඕන දේ · තේරුම · දැන් (live)" card. Everything is drawn from the live Bybit feed only (the old "no footprint" placeholders are gone).
- **Risk calculator removed** from the Order Flow page (it is still on the AI Analyst page).
- New charts from the order-flow-screener ideas (`public/js/of-charts.js`): Volume Profile (Total / Buy / Sell / Delta), Depth of Market, OBI history, rolling volume Z-score.
- Fixes: duplicated "දැන්: දැන්:" in the Iceberg row, flat green delta dashes when a 15 s bucket had no delta, overlapping right-hand labels (POC / VWAP / Last).

## v2.51.0: Order Flow and AI Analyst you can trust (reliability update)

**Order Flow (live)**
- **Signal lock**: a signal must hold 6 s before it counts. Then Entry / SL / TP1 / TP2 are **frozen** (no more moving every tick) and followed on the real tape (high / low of every print) until SL, TP1 / TP2, expiry (3 candles, 5-30 min) or a confirmed opposite signal. A same-moment SL + TP counts as SL.
- **Grade A / B / C** from how many independent evidence groups agree (aggression, spot, book, absorption / iceberg, prints / liquidations, EMA trend). The old "confidence %" looked like a win probability; the grade replaces it on the card.
- **Data-quality gates**: stale order book (> 15 s), wide spread (> 0.15 %), dead tape (< 12 prints / min) and macro events (FOMC / US CPI) block or cap the signal. A counter-trend signal is never grade A and carries a warning. The status bar shows book age and trades / min.
- **Live forward-test** (this device only): every locked signal's result is stored (win / loss / R, by grade). Small samples are labelled as unreliable.
- Risk calculator (balance, risk %, leverage -> size, margin, liquidation warning), optional sound / vibration on lock.

**AI Analyst**
- **Data check**: the app re-reads the same market data and computes, with plain rules, what trend, price location, sweeps, order flow and futures crowd really say. The AI's claimed groups are compared with it and **the grade is capped by the data**, not by the AI's claim. Disagreements are shown.
- Stop / target placement checks (stop on a liquidity pool, level blocking TP1), FOMC / CPI cap, data-gap cap, plan validity window with a live "waiting / zone / moved away / invalid / expired" status that follows the live price.
- **Plan history + Check results**: LONG / SHORT plans are saved on this device and replayed on 5m candles (conservative rules) to show SL / TP1 / TP2 / TP3 / missed.
- Same risk calculator under the plan.

Files: `lib/ai-verify.js`, `lib/ai-tradeplan.js`, `api/ai.js`, `public/js/orderflow-engine.js`, `orderflow.js`, `risk.js`, `ai.js`, `aiplan.js`, `events.js`; tests `orderflow-lock-test`, `ai-verify-test`, `aiplan-track-test` (all in `npm test`). No new environment variables. Deploy: replace files, push, Vercel redeploys.

## v2.50.0: Market Direction on the live Order Flow page

- **1. Market Direction**: live verdict (Buyers / Sellers / unclear) from the live candle delta, 1m and 5m delta and the 10 minute CVD, plus a footprint of the **live (still forming) candle only**: Bid volume (red) | price with bid x ask | Ask volume (green) | Delta per price, POC row, current price row, imbalance (3x), absorption and iceberg marks, candle countdown and totals. The Green / Red / Delta explanation sits under it.
- **What to look at / meaning / right now (live)**: Delta, CVD, Footprint, Absorption, Iceberg, POC, each with the live reading.
- **Step-by-step note (Sinhala)** at the bottom of the page: 6 steps of reading order flow; each step shows live whether the data agrees with the direction (✓ / ✗ / –), and how many of steps 1-5 agree.
- Nothing was removed: signal card (Entry / SL / TP), footprint history chart, Delta + CVD chart, metrics, order book, big prints / liquidations and the checklist are all still there.
- New `tests/orderflow-direction-test.mjs` (also in `npm test`); the UI test now checks the three new panels.

## v2.49.0: live Order Flow page + real taker flow in the AI analysis

- **Order Flow (Delta, CVD & Absorption) is now a live page** (`js/orderflow.js` + `js/orderflow-engine.js`). It connects straight from the browser to the Bybit public WebSocket (no API key): perp trades, order book (50 levels), liquidations and spot trades. It shows the live signal (LONG / SHORT / WAIT) with Entry zone, SL, TP1 and TP2 (fees included, same stop rules as every other plan), a Bid x Ask footprint with POC / VWAP / VAH / VAL, Delta + CVD (perp vs spot), book imbalance and walls, big prints, liquidations, absorption and iceberg marks, and a signal checklist. The detectors are ported from the `order-flow-mcp` project.
- If the feed drops it reconnects by itself and the page says **Live නෑ / Stale**; no signal is shown until live trades are flowing again. The old candle-based estimate is only used inside the MTF matrix and the backtests (history has no live prints).
- **AI analysis** now gets the real taker delta (last 1000 Bybit prints, server side) in its dossier. If Bybit is unreachable that part is left out, never guessed.
- Fixes: the AI test mock did not cover the Bybit prints request (6 false failures); one order-flow test threshold was wrong; `npm test` now also runs `orderflow-ai-test` and `orderflow-ui-test`.


## v2.48.0: full scan, security and stability fixes
- **Local / Termux server crash fixed**: a request such as `/%00` (NUL byte in the URL) crashed the whole Node process. It now answers 400, and every request is wrapped in a safety net so one bad request can never stop the server.
- **AI access code could be guessed**: wrong `AI_ACCESS_CODE` attempts were not counted by the rate limit. They are now (10 tries per minute per IP).
- **Double model call removed**: when LangChain failed late without an HTTP status, the plain engine called the model a second time and could run past Vercel's 60 s limit (a 504 with no message). A slow LangChain failure now ends cleanly with a timeout message.
- **News outage lasted 3 minutes**: an empty news answer was cached. Only real news is cached now.
- **AI page**: futures text is escaped exactly once (no more "already escaped" guess).
- Checked with the whole test suite (27 files) and a real Chromium run over all 27 menu pages (no JavaScript errors, no sideways scrolling on a 412 px phone), plus the Service Worker and Journal page.
- **Deploy**: replace the files, push to GitHub, Vercel redeploys. No new environment variables.


## v2.47.0: the AI writes its own Entry / SL / TP (LangChain), plus fixes
**Menu: ✨ AI Analyst → 🎯 AI Trade plan**
- The plan no longer comes from the SMC / Fib / MSNR engines. The **AI itself** builds Entry, Stop loss and TP1 / TP2 / TP3 from live market data that the server collects (`lib/ai-market.js`):
  - **Candles**: 3 timeframes per style (Scalp 1H/15m/5m, Day 4H/1H/15m, Swing 1D/4H/1H) + daily, closed candles only.
  - **Key levels**: PDH/PDL, PWH/PWL, PMH/PML, day / week / month open, Asia and London session high/low, day and week VWAP, volume profile (POC / VAH / VAL), round numbers, unfilled imbalances.
  - **Liquidity**: equal highs/lows, unswept swing highs/lows, recent sweeps, order-book walls.
  - **Order flow**: taker buy/sell delta, CVD trend and divergence, volume spikes, absorption.
  - **Futures**: funding, open interest change (new longs / new shorts / short covering), long/short ratios, taker ratio.
  - **News**: latest headlines (+ Crawl4AI pages when `CRAWL4AI_KEY` is set), read as untrusted text.
- **LangChain** drives the model call (prompt template, chat model, output parser). `@langchain/*` are now in `package.json` `dependencies`, so Vercel installs them on deploy (before, they were only installed by an optional command, so LangChain stayed off).
- **Safety net**: a model can slip, so every plan is checked on the server: price order (SL < Entry < TP1 < TP2 < TP3 for a long), entry within 2.5 ATR of the price, stop 0.25 to 3.5 ATR, R:R after fees at least 1:1.5 (TP1 at least 1:0.8). A bad plan gets one repair round (the model sees the exact errors); still bad means **WAIT**, never a bad order. The grade is capped by how many independent evidence groups agree (levels, liquidity, order flow, futures, news, structure). The order type (market / limit / stop) is derived from the numbers.
- The card shows the plan, the reasons per evidence group, risks, what cancels it, the levels it was built on, and a "Data the AI used" panel. Copy plan button included.

**Bug fixes in this version**
- A slow plan or chat answer for one coin could appear on the page of another coin after you switched. Late answers are now dropped.
- LangChain JSON handling: a model that wrapped its JSON in text made LangChain fail and the app then called the model a second time on the plain engine. JSON is now read once with a tolerant reader.
- `maxDuration` of `/api/ai` raised from 30 to 60 s (market data + model + repair round).
- Node 20+ is required now (LangChain 1.x). `start.sh` installs LangChain on first run.

**Deploy**: commit `package.json` (and the `package-lock.json` that `npm install` creates), push, Vercel redeploys. Keys stay server side (`AI_API_KEY` or `AI_KEY_*`). The Futures / order-book data comes from Binance; if Binance blocks your Vercel region, the plan still works and says which data was unavailable.

Files: `lib/ai-market.js`, `lib/ai-tradeplan.js`, `lib/ai-engine.js`, `api/ai.js`, `public/js/ai.js`, `public/js/aiplan.js`, `tests/ai-test.mjs`.

# (v2.46.0 notes, the plan below came from the rule-based engines)

## v2.46.0: AI Analyst, Entry / SL / TP, LangChain, multi-provider
**Menu: ✨ AI Analyst**
- **🎯 Trade plan (Entry / SL / TP1-3, R:R)**: calculated by the app's own SMC + Fib + MSNR engines on closed candles (the same engines and rules as the Multi-Timeframe page). **The AI never invents price levels.** It reviews the plan (strengths, risks, what cancels it). A `WAIT` plan is a watch level only. Copy plan button included.
- Explain the current analysis, news summary, and Q&A. Tick "Use the latest news" to answer with news excerpts (RAG).
- Sinhala / English.

**AI keys (server side only, never in the browser, never committed)**
- One key of any provider: `AI_API_KEY`, or one key per provider: `AI_KEY_OPENAI`, `AI_KEY_ANTHROPIC`, `AI_KEY_GEMINI`, `AI_KEY_DEEPSEEK`, `AI_KEY_GROQ`, `AI_KEY_OPENROUTER` (+ Moonshot, SambaNova, Fireworks, xAI, Mistral, or any OpenAI-compatible API). See `.env.example`.
- **Provider switcher** on the page (the CC-Switch idea): pick the active provider, press Test, and with 2+ providers a failing one is skipped automatically.
- Provider base URLs for the extra providers were taken from the CC Switch presets. Set `AI_MODEL` / `AI_MODEL_<NAME>` if a default model name is rejected.

**LangChain (optional, one command)**
- `npm run setup:langchain` installs `@langchain/core`, `@langchain/openai`, `@langchain/anthropic`, `@langchain/textsplitters`. Commit `package.json` and `package-lock.json`. Without it the app uses its own plain-fetch engine, so nothing breaks.
- With it: LangChain prompt templates + chat models + JSON output parser (plan review), and the LangChain text splitter for news RAG. If LangChain ever has a problem, the plain engine takes over for that request.

**Crawl4AI (optional)**: `CRAWL4AI_KEY` (Crawl4AI Cloud). Top article pages are read as Markdown, split, and only the chunks relevant to the question go to the AI. Pages are cached 15 minutes to save free credits.

**Protection**: set `AI_ACCESS_CODE` on a public site. Also rate limited per IP and per day (`AI_DAILY_LIMIT`).

Files: `api/ai.js`, `lib/ai-*.js`, `public/js/ai.js`, `public/js/aiplan.js`, `tests/ai-test.mjs`, `.env.example`.

# (older notes)

> Re-issue note: the first v2.36.0 zip had a bug (layer buttons crashed the click handler, so On/Off did nothing). Fixed here and tested in a real browser (Chromium): All / SMC / OB / FVG / LQ / BOS toggles change the chart. Also added: auto-refresh fallback when the WebSocket is blocked (`● LIVE (poll)`), a port-443 WebSocket endpoint (and the CSP entry for it), stricter FVG filter (only unfilled gaps).

## v2.43.0: readable plan charts, one trade decision
- Fix: Fib / SMC / MSNR plan levels far from price no longer squash the candles; they show as edge arrows with % distance.
- Clean chart while a plan is On (tap a layer button to bring layers back). Duplicate Fib entry labels removed. Taller chart.
- New: `public/js/verdict.js` decision card (LONG / SHORT / WAIT, grade, distance, R:R after costs, reduced risk for weaker grades).

## v2.42.0: SMC trend engine, scan fixes, scale

- **New SMC trend engine** (`public/js/smctrend.js`): each timeframe gets a real trend read (close-based BOS/CHoCH over up to 300 candles, swing sequence HH+HL / LH+LL, EMA stack, premium/discount, protected swing). The Multi-Timeframe page has a new "SMC Trend" card: per-timeframe strength bars plus a top-down reading (aligned continuation, pullback inside a higher-timeframe trend, range). The SMC row of the matrix uses the same engine, so it no longer shows Neutral on quiet timeframes.
- **Fix**: `evaluateTimeframeBias` called mixed swings (HH with LL, LH with HL) Bullish / Bearish. They are Ranging now.
- **Fix**: the SMC stop anchor followed price down after a sweep, so a setup could never become INVALIDATED. The anchor is now the sweep-to-break extreme and any candle after the break that trades beyond the stop invalidates the setup.
- **Scale**: candle cache time per timeframe and dropped when a candle closes, in-flight request sharing, CDN cache time per interval on `/api/klines`, gzip + ETag/304 on the local server (180 KB script -> 42 KB).

## v2.41.0: SMC engine validation + quality grade

- Fix: the SL anchor (sweep extreme) used candles up to the end, not up to the CHoCH. Now it is the real extreme of the sweep move up to the CHoCH, and if price takes that extreme out AFTER the CHoCH the setup is dead (NO TRADE).
- New check: CHoCH must be a real impulse (displacement): an FVG in the leg or a body of at least 1.2 ATR.
- Entry OB is now the ORIGIN candle of the CHoCH leg (most extreme opposite candle), not just the last opposite candle.
- New check: setup must be fresh. If the entry zone was already touched after the CHoCH and price moved away, or the CHoCH is older than 60 candles, it is not a new entry. Price already past TP1 also kills the setup.
- New quality score 0-100 (grade A / B / C): sweep of EQH/EQL or previous-day high/low, OB+FVG POI, strong displacement, OB+FVG entry zone, London/NY kill zone, MTF structure agreement, TP2 at 1:5+. Only grade A or B counts as an entry; grade C shows LOW QUALITY. The chart plan label shows the grade.
- Tests updated (`tests/smctd-test.mjs`).

## v2.40.1: chart auto-fit + realistic SMC TP2

- Fix: one old giant candle or a very far TP (e.g. 1:51) squashed the whole entry chart flat. The price axis now ignores outlier old candles and only stretches to TP levels that are reasonably close; far targets show as a ▲ label at the top edge.
- Fix: SMC TP2 was sometimes the far HTF high (1:50+), so the SL was always hit first. If the HTF target is beyond 12R, TP2 becomes a reachable 6R (at least TP1 + 1R) and the far level is kept as a note.

## v2.40.0: full scan, Multi-Timeframe fixes

- Scan: syntax check of every file, full test suite, and a new edge-case stress test (`tests/mtf-edge-test.mjs`: flat, tiny / huge prices, zero volume, straight trends, spikes, short history, 2 and 3 timeframes) across the SMC, MSNR and Fibonacci engines, entry / TP / SL plans, channel, forecast and the chart drawing. No crashes and no NaN / Infinity found.
- Fix: with a custom preset of 4 timeframes, the SMC / MSNR / Fib overlays of the middle timeframe were drawn on BOTH middle charts (zone positions are only valid for one timeframe). Now only the right chart gets them, the other middle chart gets price-only lines.
- `package.json` test script runs the new stress test; service worker cache name changed.

## v2.39.0: Fibonacci Plan (Multi-Timeframe page)

- New **🎯 Fib Plan On/Off** button next to SMC Plan and MSNR Plan on the entry chart. One plan mode at a time.
- Engine `js/fibtd.js` follows the multi-timeframe Fibonacci retracement method: HTF trend (HH/HL or LH/LL), HTF swing Fib (low→high in uptrend, high→low in downtrend) with 38.2 / 50 / 61.8 / 78.6 (golden zone 50–61.8), lower-TF swing Fib overlapping the golden zone (confluence), LTF trigger (engulfing, pin bar or minor structure break), SL beyond HTF 78.6%, TP1 prior swing, TP2 127.2%, TP3 161.8% (TP2 needs at least 1:2).
- Chart overlay: golden zone box, Fib levels and extension levels on the HTF chart, lower-TF Fib levels on the middle chart, confluence box + ★ Fib entry + trigger markers + Entry/SL/TP1/TP2/TP3 on the entry chart.
- A card under the charts lists each step (✅/❌), the plan, leverage from the risk calculator, and all Fib prices.
- New test `tests/fibtd-test.mjs`.

## v2.38.1: full project scan and fixes

- `api/news.js`: a failed news request (502) was sent with `s-maxage=180`, so the CDN could keep serving the failure for 3 minutes. Only successful responses are cached now.
- `api/news.js`: HTML entities are decoded in one pass (no `&amp;lt;` becoming `<`) and numeric entities such as `&#8217;` are decoded.
- `api/telegram.js`: a request using the server (env) Telegram credentials was counted twice by the rate limiter, so only 10 alerts per minute got through instead of 20.
- `public/js/app.js`: a slow, older response could overwrite a newer pair / timeframe / route (switching coins quickly showed the wrong candles). Every load now has a sequence guard.
- `public/js/app.js`: the 45 s background refresh no longer runs while the tab is hidden and no longer re-renders while you are typing in any input.
- `public/sw.js`: `consensus.js` and `staged.js` are pre-cached, so the app starts fully offline.
- New test `tests/scan-v2-fixes-test.mjs`; fuzz-checked the Multi-Timeframe pipeline (11 timeframes, flat / crash / zero-volume / 1e-8 price data): no exception, no NaN.

## v2.36.0: Multi-Timeframe charts: live candle, per-method on/off, closed-candle entry
- **Live candle** on every timeframe chart (Binance WebSocket per timeframe). The forming candle moves tick by tick (dotted outline), a `Live <price>` line follows it and each card shows `● LIVE` and a `⏱` countdown to the candle close.
- **Entry / SL / TP use CLOSED candles only.** The live candle is drawn but never fed into the analysis, the plan or the forecast, so the entry no longer jumps while a candle is forming. When a candle closes the page re-analyses itself (fresh klines, with retry if the exchange is a few seconds late).
- **Layer buttons on every chart**: `All`, `SMC` (OB, FVG, LQ, BOS/CHoCH), `MSNR`, `S/D`, `EMA`, `Channel`. Tap a group to switch all of its parts, tap a small button (OB, FVG, LQ, BOS/CHoCH) for one part. Dashed border = some parts on. Saved per timeframe.
- New real **FVG zones** (last 5 unfilled gaps); short-side OB is now red (it was green).
- Fixes: price labels at the right edge no longer overlap (High/Sweep, Low/CHoCH); plan labels and structure labels share one collision-free column; the coin box accepts only letters/numbers; drag to move the chart; the page no longer re-renders every minute while the live stream is connected (no flicker, no lost scroll).
- Files: `public/js/mtfpro.js`, `public/js/api.js` (`fetchCandles(..., { fresh })`, `liveCandle`), `public/css/mtfpro.css`, `tests/mtfpro-test.mjs` (144 draws, no NaN, in `npm test`).

# CryptoAnlais Pro v2.35.0

## v2.35.0: Multi-Timeframe chart and Entry cards, 10+ upgrades
Chart (Market Chart on the Multi-Timeframe page):
1. **Price scale**: 5 grid prices are written on the chart, so levels can be read without guessing.
2. **Live price line**: dashed line across the chart, green when the newest candle is up and red when it is down (the price tag follows the same colour).
3. **Candle countdown**: `⏱ mm:ss` in the chart header shows the time left until the newest candle closes (days / hours for 1D and 1W).
4. **Drag to move, pinch to zoom**: drag left / right to move, two fingers to zoom, Ctrl + wheel on a computer. Only the chart is redrawn (the page does not reload), up / down still scrolls the page. The old ◀ + − ▶ Reset buttons still work.
5. **Crosshair**: tap (or hover with a mouse) to see the price and time under your finger, and that candle in the OHLC bar. Tap again to hide it.
6. **Volume bars** layer (on by default, bottom of the chart).
7. **EMA 20 / 50** layer (off by default).
8. **% and Risk : Reward on every level**: SL shows the loss % (-), each TP shows the gain % (+) and `1:RR`, also for the Forecast plan and for levels that sit outside the view (listed in the corner).
9. **Quick view** buttons: Clean, SMC, ICT, Fib, All. One tap sets a clean set of layers (Volume and EMA are not touched).
10. **Full screen** chart (button in the chart header, `Esc` or Close to leave). Taller chart, same gestures.
OHLC bar now also shows the candle change % and volume.

Entry · SL · TP cards:
- Every TP row shows the gain % next to its Risk : Reward.
- New **📋 Copy plan** button on each plan card (pair, timeframe, direction, Entry, SL, TP1-3 with % and RR). Ready to paste into notes or chat.

Technical: new file `public/js/mtfview.js` (presets, % maths, countdown, EMA, copy text, gestures), `renderMTFChart` now returns its geometry and takes an options object (`{ height }`), service worker cache `cryptoanlais-v2.35.0-mc1`. New `tests/mtf-chart-test.mjs` (in `npm test`): 90 chart renders with every layer on / off, all zoom / pan limits, drag, pinch, wheel, tap and hover gestures on a fake DOM.

## v2.34.0: no more contradictions on the Multi-Timeframe page
Problem: the page had four engines that each answered "which way?" alone (Final MTF bias, SMC / ICT / Fibonacci plans, Smart Entry, Forecast). So it could show "Bullish, Risk Low, Counter trend None" next to "Methods disagree on 5M", a LONG plan agreed by only 1 method (4 theories against), and a Forecast saying WAIT 50% / 50%.
- New **⚖️ One verdict** card (top of the page). It compares bias, method plans, Smart Entry and Forecast and shows ONE result (clear / caution / wait) with the exact reasons. New file `public/js/consensus.js`.
- **Market Summary** now counts the method plans: timeframes where most plans point against the bias are listed as Counter Trend, a new **Method agreement** row shows where methods are split, and Risk is no longer Low when they disagree.
- **Trading Suggestion** no longer says "Look for Buy opportunities" while the verdict is wait. Its levels are tagged **Watch only**.
- **Smart Entry** bug: ENTER could appear even when most entry-timeframe plans, or most theory plans, pointed the other way, or when the Forecast had no lean. New gates: more plans agree than disagree, theory plans not against, Forecast leans the same way. A plan shown while not ENTER is tagged **WATCH ONLY** with a "Contested" note.
- Three different counts were all called "Gates". Now: **Entry gates** (Smart Entry) and **forecast gates** (Forecast).
- New `tests/consensus-test.mjs` (in `npm test`) reproduces the screenshot case and checks that ENTER can never appear with contested plans.

## v2.33.0: Smart Entry (staged multi-timeframe pipeline) + hot coin picks
- New **🎯 Smart Entry** card on the Multi-Timeframe page. Pick your timeframes and ONE **entry timeframe**. Each timeframe gets a job and is judged only by the methods that fit it:
  1. **Direction** (highest timeframe): Dow, MSNR support/resistance, Mean Reversion, Wyckoff, Elliott, AMT, EMA, Ichimoku, MPT, EMH + nearest support / resistance.
  2. **Setup zones** (next timeframe): SMC, ICT, SMC liquidity, Fibonacci, VPVR / VWAP, Order Flow, MSNR.
  3. **Trigger** (timeframes between): RSI, MACD, Bollinger, Order Flow, Reflexivity, ICT, SMC.
  4. **Entry** (your timeframe): all 20 methods (9 classic + 11 theories) + the Entry / SL / TP of SMC, ICT, Fibonacci and Forecast, with the confluence zone where they overlap.
- Result: **ENTER LONG / SHORT (grade A or B)**, **WAIT: setup** or **NO TRADE**. ENTER appears only when every gate passes (live data, direction agrees, setup and trigger not against, 50%+ of entry methods agree and under 30% against, plan with TP1 1:1.5 after fees, price not chasing, Forecast not against, no FOMC / CPI close).
- New **🔥 Hot coin picks** replaces the old "50 coins" scan: the 40 most traded Binance coins (24h volume above 20M USDT, biggest movers first) are scanned on YOUR timeframes and entry timeframe. 5 are shown at a time (**Show 5 more**), filter All / Long / Short, green = long, red = short, dashed = almost.
- Page order: coin search (live price, online badge) → hot picks → timeframes → entry timeframe → Smart Entry → final bias → Forecast → results → chart → plans → method detail. Menu, search bar, online counter, Forecast, risk calculator and chart layers are unchanged.
- Forecast is now cross-checked inside Smart Entry (a Forecast pointing the other way blocks ENTER).
- New `tests/staged-test.mjs` (in `npm test`). Not measured on real market data in this build: watch the live signal record before risking money.

## v2.32.0: Entry / SL / TP fixes for all 21 methods
- Fix: **SMC plans could show TP1 / TP2 already behind the live price** (e.g. a LONG with TP1 under the price). Targets the price already passed are now dropped; a plan whose stop was already touched is no longer shown.
- Fix: **limit entry on the wrong side**. With price already inside the zone, the limit was the zone middle even when that fills at once. Now it is never worse than the live price (SMC, ICT, Fibonacci).
- Fix: ICT / Fibonacci no longer drop the whole plan when the nearest target was passed; they use the next real liquidity ahead of price, still needing 1:1 after fees.
- Fix: **11 theories**: TP2 could sit closer than TP1 (Dow, MSNR, AMT); stops of 0.03% with RR 10+ or 6%+ wide. Stop is now kept between 0.8 and 3.5 ATR (wider = WAIT with the reason), TP2 is always beyond TP1, RR is after fees.
- Fix: chart **ENTRY line** is the real entry price (market = live price), not always the zone middle. Right-side tags (TP / SL / ENTRY / live price) no longer overlap. Theory page chart shows prices and lists levels outside the view in the corner.
- Checked: forecast Entry / SL / F1-F3 (no geometry problem in 136 random plans), Chart Analysis Fib retest / Auto Fib logic.
- New `tests/plan-levels-test.mjs` (in `npm test`).

## v2.30.0: full project scan and fixes
- Fix: **Chart Analysis** rebuilt itself every 45 seconds (the app's background refresh), so the selected drawing tool went back to Cursor and a half-drawn line was lost. The chart page now refreshes only through its own live candle stream.
- Fix: the **forecast live record** was saved without the timeframe length, so its safety check (the loaded candles no longer reach back to the forecast) never ran. It now does, so a forecast is never judged with the wrong candles.
- Fix: Telegram messages were cut at 1000 characters, which could split an HTML entity and make Telegram refuse the alert. The limit is now 3800 and the cut is always clean.
- Fix: version text was out of date (menu said v2.28.0, style files used `?v=2.26.0`). All places now say 2.30.0, and the service worker cache name changed so phones load the new files.
- Checked and found clean: all 11 test files, syntax of every file, every page with live data, with no network, with HTTP 500, with garbage data and with very short data, a click through all buttons on Home, MTF, Chart Analysis, Scanner, Backtest and SMC, and 1,600+ random candle series through every indicator, theory, forecast and backtest function (no crash, no NaN).

## v2.26.0: Chart Analysis upgrade (10 TradingView-style updates)
1. **Full screen** button (header). Bigger chart, keeps working when you change timeframe. Exit with the button, `F` or `Esc`.
2. **Fib retest + Golden pocket** tool (Gann and Fibonacci group and left bar). Draws all levels, shades the golden pocket (0.618 to 0.65), marks every candle that came back into it (R1, R2...) and shows a status: Waiting (with % away), In zone, Held, Broke 0.786, Invalidated. Separate **Golden pocket zone** tool draws the zone only.
3. **Auto Fib (last swing)** one tap: finds the last swing high / low and draws Fib retest on it.
4. **Saved analyses** (bookmark icon): every coin / timeframe you drew on, with preview image, drawing count, date and a note. Open one to jump to that coin with its drawings. Drawings made by older versions are listed too.
5. **Chart image**: Download PNG, Share image or Copy image. Only the chart and your drawings, with pair, timeframe, price and time added.
6. **Drawings are saved by time**, so they stay on the right candle after a reload or when new candles arrive (also fixed drawings drifting when the oldest candle is dropped). Drawings saved by older versions keep their old position until you move or redraw them once.
7. **Style** button on a selected drawing: line width, solid / dashed / dotted, edit text, lock.
8. **Chart type**: Candles, Hollow, Heikin Ashi, Line, Area, plus grid on / off (sliders icon).
9. **Keyboard shortcuts**: `Alt+T` trendline, `Alt+H` horizontal line, `Alt+V` vertical line, `Alt+F` Fib retracement, `Alt+G` Fib retest, `F` full screen, `Del` delete, `Ctrl+Z` undo, `Esc` cancel.
10. **Layers** now has Show / Hide and Lock per drawing; **Latest** button jumps back to the newest candle; double tap the price axis resets the price scale. Remove all keeps locked drawings.
- The retest status is a description of what price already did on the chart. It is not a prediction or a signal.

## v2.25.0: Chart Analysis
- New menu page **Chart Analysis**: TradingView-style live candle chart, coin search, timeframes 1m 5m 15m 1H 4H 1D 1W, drawing tools (trend, Gann/Fib, patterns, measure, shapes, annotation), undo, layers, save.
- Fix: timeframe buttons on Chart Analysis called a function that does not exist (`loadDataAndRender`); now `loadAndRender`.
- `/api/klines` accepts 1m.

## v2.24.0
- Risk calculator inputs restyled; they no longer overflow on phones.
- Chart: removed the verdict badge drawn over the candles; only BOS and Entry/SL/TP are on by default (tap a chip to add layers).
- Signal card lists every failed gate (was cut at 4).

## v2.23.0: security fixes
- **Action needed:** server Telegram credentials now also need a `TELEGRAM_ALERT_KEY` env var (a long random text). Enter the same text in the app's Alert Key field. Without it, server-credential alerts are refused.
- Journal CSV export: closed a spreadsheet formula injection gap.
- Tickers API has an overall time limit; online counter memory is capped.

## v2.22.0
- `start.sh` works from any folder and checks for Node.js 18+.
- Clear message when the port is already in use.
- Windows: double-click `start.bat`.

## v2.21.0: BUY / SELL / WATCH / WAIT signal
- The forecast card now opens with one clear verdict. **BUY / SELL** appears only when all 8 gates pass; otherwise **WATCH** (leaning, but a gate holds it back) or **WAIT**. The card names every failed gate.
- Gates: strong signal (6/7+ safety checks) · a trade plan proven on this coin's history · TP1 RR 1:1.5+ after fees · stop distance 0.25%-6% · price still fits the entry (not chasing, not past the stop) · RSI not stretched (long < 75, short > 25) · all selected timeframes live · no FOMC / CPI from 12 h before to 2 h after.
- Grade A needs 3 of 4 extra confirmations (second timeframe agrees, better than a coin flip on unseen data, live record proven, funding / BTC filter not against). Otherwise grade B.
- Forecast odds are unchanged and still held between 35% and 65%. The signal is a filter on top of them, not a higher probability.
- Every BUY / SELL is saved in the forward-test log and later judged (TP1 before the stop). The card shows this live signal record, so the number to trust is the live one, not the backtest.
- Telegram: one alert per coin + timeframe + direction per 6 hours, only for a signal that passed every gate (replaces the old "Strong" alert).
- New `tests/forecast-signal-test.mjs` (in `npm test`): each gate blocks alone, BUY / SELL never without all gates, quiet on no-edge data, log tagging.
- Not measured on real market data in this build (no network here). Run `node tools/research.mjs BTCUSDT 1h 10000` and watch the live signal record before risking money.


## v2.20.0
- Live record: old forecasts are no longer judged with unrelated later candles. Records already saved are not recalculated.
- Backtest: a gap through the stop fills at the open; the last candle can close a trade; out-of-sample no longer reuses 5 in-sample bars.

## v2.19.0
- FOMC / CPI warning on the forecast trade idea (list in `public/js/events.js`).
- Forecast live record on the journal page.
- Research tool splits results by funding rate. Open interest and long/short history are not included.

## v2.18.0
- Forecast plans against the highest usable timeframe's bias are now blocked.
- `node tools/research.mjs BTCUSDT 1h 10000`: long history, one-feature-off comparison, regime and ICT session split. Measures direction after 6 candles (no fees, no funding / BTC overlay).

## v2.17.0
- Plan expectancy (R) now includes filled setups that hit neither TP1 nor SL. They were left out before.
- `node tools/compare-zones.mjs BTCUSDT 1h` compares the forecast with zones off and on, using real Binance candles.

## v2.16.0
- Forecast score now includes a simplified FVG / order block / Fib 0.5-0.786 check (at most +/-0.15). Plan history and the TP1 time window use the same score. Improvement on real market data is not measured.

## v2.15.0
- Forecast plan shows a TP1 time window (middle 50% of past winning setups) and the median time on the chart tag. Hidden below 10 past wins. It is not the chance of reaching TP1.

## v2.14.0
- New Trade Journal (`/journal.html`): R multiple after costs, win rate, total R, CSV export. Saved in this browser only.
- Offline: deep links now open the app shell.
- Telegram env credentials: other-website requests refused, 60 per hour cap per instance.

## v2.13.0: Forecast calibration fix

- **Forecast odds were over-confident.** The step that turns a signal into a probability (`kFrom`) started at 10% even when a timeframe's history showed no edge at all (accuracy 50%), and followed the best case of a lucky streak. On random data this produced 60-65% calls that came true 0-36% of the time. The step is now calibrated: `k = shrunk edge / average |score|` (no proven edge = exactly 50 / 50), the shrink is stronger (30 pseudo-samples), and a proven record is blended with its pessimistic end (Wilson lower bound).
- Measured walk-forward on synthetic data (forecast at candle t, outcome at t+6): no-edge data Brier skill -0.32% to -0.07% and mean distance from 50% 0.011 to 0.003; real-edge (trending) data still 14.2% to 13.5% skill and unchanged direction accuracy.
- Decayed or muted timeframes now give exactly 50 / 50 (was a 2% nudge).
- **Headline direction fix.** With honest odds near 50% the card said "no clear direction" even when every timeframe was Bullish. The overall lean now follows the weighted vote of the timeframes' bias (net vote of 30% or more); the Up / Down % stays honest and a note explains when the odds are flat.
- New `tests/forecast-calibration-test.mjs` (in `npm test`): honest on no-edge data, still better than a coin flip on real-edge data, probabilities stay inside 35% to 65%.

---

## v2.12.0 (previous)

## v2.12.0: Multi-timeframe accuracy fixes (full scan)

- **SMC / ICT plans ignored the timeframes you selected.** The higher-timeframe context was hard-wired to 1D / 4H / 1H / 15m / 5m, so a selection such as 15m / 30m / 2H or 6H / 12H / 3D / 1W had no HTF bias and every plan was rejected. The context now follows your selection: for each timeframe the two highest selected timeframes above it are the HTF, the three highest below it are the LTF (the highest timeframe uses itself as the reference). New `smcContextMap()` in `mtf.js`; the SMC page keeps the classic five.
- **PDH / PDL / PWH / PWL were one period behind.** The app holds closed candles only, so "today" was computed as yesterday and PDH / PDL were really the day before yesterday. The reference time is now the end of the newest closed candle. A level is also left empty (not a partial range) when the data does not reach back a full previous day / week, e.g. 5m candles only.
- **OKX fallback used the wrong candles for 6H and longer.** OKX opens those bars at 00:00 UTC+8; the fallback now asks for the UTC bars (`6Hutc`, `12Hutc`, `1Dutc`, `3Dutc`, `1Wutc`) so they match Binance.
- **Data source is now honest.** `/api/klines` sends `X-Kline-Source` (binance / bybit / okx) and the Data check shows the real exchange (e.g. `okx-proxy`) instead of always "binance-proxy".
- Candle cache is bounded (no unlimited growth during the multi-coin scan). Service worker precaches `forecast.js`, `forecastlog.js`, `alignscan.js` and uses a new cache name, so old files are not kept.
- New `tests/mtf-context-test.mjs` (in `npm test`).

---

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

## v2.9.7: Forecast plan on the chart automatically + plan status + chart data

- **Chart**: the forecast's Entry zone, Stop Loss and TP1 / TP2 / TP3 are now drawn on the chart by themselves (tags `F·ENTRY`, `F·SL`, `F·TP1..3`) inside the forecast zone, whichever method tab is selected. Choosing the Forecast tab still shows it as the main plan. Same rule as the cone: only while the newest candle is in view.
- **Plan status** on the forecast trade idea, checked against the live price: in the entry zone, waiting for the pullback (with the distance), moved through the zone towards the stop, TP1 already reached (do not chase), or Stop Loss level already touched (plan is dead). Same rules for LONG and SHORT.
- **Chart data used** (inside "වැඩි විස්තර"): data source and live flag, closed candles used, last closed candle time, last close, EMA20 / EMA50, RSI(14), ATR(14) and the 1 sigma expected move, so every number can be checked against any chart.
- **📋 Copy plan** button: pair, timeframe, direction, entry zone, stop, targets with RR and the forecast odds, as plain text for notes or chat.
- New tests: status rules for both directions, forecast ladder on the chart (and not when panned back), data carried by the forecast row, copy button and data panel on the page.

## v2.9.6: Forecast on the chart + trade idea + risk calculator

- **Chart**: new **🔮 Forecast** layer (on by default). A cone to the right of the newest candle shows where price may go over the next 6 candles (dark = about 68%, light = about 95%), with the Up / Down %, nearest resistance / support and the "invalid if price hits" level. The cone only shows when the newest candle is in view (not while panned back).
- **Forecast trade idea**: a fourth method tab, **Forecast**, next to SMC / ICT / Fibonacci. Entry (pullback limit zone), Stop Loss and TP1 / TP2 / TP3 are built from the forecast and checked by the same geometry rule as the other methods. Each plan shows how often similar setups worked on that coin's history, and is marked "weak edge" when that history is thin or poor. **Chart එකේ පෙන්නන්න** puts the plan on the chart.
- **Plain-language card** (Sinhala): a colour headline, "where price may be", "what cancels this" and confidence. Details are tucked into a "වැඩි විස්තර" section.
- **Risk calculator**: account size + risk % gives the position size, the maximum loss at the Stop Loss and the profit at each target (before fees). Your two inputs are remembered in the browser.
- New tests: plan geometry for every timeframe, chart renders with the cone (and without), calculator maths, card content.

## v2.9.5: MTF Forecast card

- New **🔮 Forecast** card on the Multi-Timeframe page (new file `public/js/forecast.js`). It scans the closed candles of every selected timeframe and gives, for the next 6 candles of each: Up / Down probability, a likely range (about 68%) and a wide range (about 95%) from realised volatility, the nearest swing resistance / support, and the level where the forecast is invalid.
- Honest by design: probabilities are held between 35% and 65%, confidence is never "High", and every timeframe shows how often the same signal was right on that coin's own history. A short or weak track record pulls the forecast towards 50 / 50. Timeframes with stale, offline or too little data are skipped, never guessed.
- It uses the same closed-candle data already loaded for the page (the existing `/api/klines`), so no new server route or API key is needed.
- New tests: probability band, range ordering, support / resistance sides, invalid data is not forecast, card renders with its disclaimer.

## v2.9.4: MTF chart controls + share as image

- **MTF chart Zoom / Pan buttons (◀ + − ▶ Reset) did nothing**: the buttons were rendered but no click handler existed. Zoom in / out, pan older / newer and Reset now work, keep the page scroll position, and pan resets when the focus timeframe changes.
- New **📷 Share Chart as Image** button under the MTF chart: saves only the chart (with the pair, timeframe, method and time) as a PNG. On phones it opens the share sheet (Telegram, WhatsApp, Gallery); where sharing files is not supported it downloads the PNG instead.
- Tests now fail if these buttons lose their handlers.

## v2.9.3: Telegram via Vercel env vars

- `/api/telegram` now falls back to the server env vars `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` when the browser sends no credentials. Add them in Vercel (Project Settings, Environment Variables, all environments) and redeploy. Locally: `TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... node server.js`.
- New `GET /api/telegram?status=1` returns `{ ok, envConfigured }` (never the token). The Telegram card shows a green "Vercel env connected" line.
- **Save Telegram** and **Send Test Alert** buttons had no click handlers; they now work.
- Env-backed sends are limited to 20 per minute per IP (best effort).

## v2.9.2 fixes (full scan)

- **Market Scanner crashed** on every run (`loadTrust is not defined`): the grade column now uses the real `getTrust`.
- **Live candle auto-refresh was broken**: the Binance kline WebSocket callback called an undefined `loadDataAndRender`, so pages never refreshed when a candle closed. Fixed (and skipped on the Scanner / Backtest pages).
- **SMC page BTC-correlation** threw a ReferenceError (`computeBTCCorrelation` was never imported). Fixed.
- **CSP** now allows `https://fapi.binance.com`, so the browser-side Futures fallback (funding rate / open interest) works when the Vercel server region is blocked by Binance.
- `/api/futures` rejects non-GET methods, Telegram alert text is HTML-escaped, `vercel.json` adds HSTS and `no-cache` for `sw.js`, `.gitignore` added.
- New `tests/static-check.mjs` (runs first in `npm test`): fails on any import with no matching export and any call to an undefined function, which is exactly the class of bug above.
- Verified: entry / SL / TP geometry on SMC, ICT and Fibonacci plans over 2,250 generated plans across 150 random multi-timeframe markets (0 violations), and all 14 pages render with no console errors on phone and desktop widths.

## v2.9.1 fixes

- **Backtester crash fixed**: `simulateSegment` referenced an undefined `htfMap`, so `runBacktest` threw a ReferenceError (the audit suite could not even finish).
- **Telegram price alerts** were only sent when browser notifications were also allowed (misplaced brace in `checkPriceAlerts`). They now send independently.
- **Local server** rejected `POST /api/telegram` with 405 and never parsed the body, so Telegram never worked on Termux. It now accepts POST for that route only (8 KB body limit, 400 on bad JSON, 413 when too large).
- **Error responses are no longer cached** by the CDN (`klines`, `tickers`, `futures` send `no-store` on failure, cache headers only on success).
- `api/klines.js`: Bybit / OKX fallbacks now respect the total time budget (no more platform timeouts), and the invalid-interval message lists every allowed interval.
- Static files get sensible cache headers locally, startup banner shows the real version, init errors show a message instead of an endless loading splash, service worker precaches the PNG icons.
- New regression tests for all of the above.

## v2.9 changes

**Entry / SL / TP for each method (SMC, ICT, Fibonacci) on every timeframe (MTF page)**
- The "🎯 Entry · SL · TP" card has method tabs: **SMC**, **ICT**, **Fibonacci**. Every selected timeframe gets its own plan for the chosen method.
- **SMC**: unchanged, from the SMC setup engine.
- **ICT**: entry = order block / FVG (narrowed to the OTE 62-78.6% band when they overlap). Stop beyond the zone and beyond the liquidity sweep. Targets are real liquidity only: equal highs/lows, previous day / week high-low, swing, opposite order block. Nothing is invented.
- **Fibonacci**: entry = golden pocket 0.618-0.65 of the last impulse leg, stop beyond 0.786, TP1 = swing extreme, TP2 / TP3 = 1.272 / 1.618 extensions. Plans are dropped when the leg is under 2.5 ATR or the retracement is deeper than 0.786.
- Every plan passes `planGeometryOk` (SL on the loss side, targets in order, TP1 at least 1:1 after fees) or shows "No valid levels" with a reason. A "Checks" list shows which conditions pass.
- New **Method x timeframe** table (arrow = direction, icon = state). It also says whether the methods agree or disagree on the chart timeframe. Tap a cell to open that plan.
- Picking SMC / ICT / Fibonacci in the bias method chips also switches the plan tab.

**Chart with automatic overlays (`renderMTFChart`)**
- Drawn from closed candles for the focus timeframe: **BOS, CHoCH** (line from the broken swing to the break candle), **order blocks, FVG, golden pocket, Fibonacci levels** (0.382 / 0.5 / 0.786, swing leg, 1.272 / 1.618), **liquidity** (EQH / EQL, PDH / PDL / PWH / PWL, sweeps) and the chosen method's **Entry zone, SL, TP1-TP3**.
- Layer chips switch each overlay on or off. The choice is remembered. Levels outside the visible price range are listed in the corner instead of stacking on the edge.

**Tests**: 60+ new assertions, including a 150-run random-data stress test (0 invalid level sets for all three methods).

---
සිංහලෙන් කෙටියෙන්: MTF පිටුවේ Entry / SL / TP දැන් SMC, ICT, Fibonacci කියන method එක එක සඳහා වෙන වෙනම, තෝරපු හැම timeframe එකකටම පෙනෙනවා. Chart එකේ BOS, CHoCH, Order Block, FVG, Golden Pocket, Fib levels, Liquidity සහ තෝරපු method එකේ Entry/SL/TP ස්වයංක්‍රීයව ඇඳෙනවා. බොත්තම් වලින් layer එක එක on/off කරන්න පුළුවන්. Levels වැරදි නම් අංක පෙන්වන්නේ නැහැ.

## v2.8 changes

**Entry / Stop Loss / Take Profit for every timeframe (MTF page, new card "🎯 Entry · SL · TP · all timeframes")**
- Every selected timeframe now gets its own card with Entry (LIMIT zone or MARKET), Stop Loss (with %), TP1 / TP2 / TP3 with RR after fees, and a small price ladder (SL, entry zone, targets, current price).
- Levels come only from each timeframe's own SMC setup engine. They are checked again in `mtf.js` (`planGeometryOk`): SL on the loss side, targets beyond entry and in order, TP1 pays at least 1:1 after fees. A plan that fails shows "No valid levels" and a reason, never numbers.
- Tiers: ✔ Entry confirmed, ⏳ At the zone, 📍 Setup ready (use LIMIT), ⚠ Unconfirmed plan (watch only, missing conditions listed), No valid levels.
- Direction follows the Final MTF bias. Each card says "With MTF bias", "Against MTF bias" or "No MTF bias". Quality = SMC checks passed (n/8). It is not a win probability.
- **Best timeframe right now** (⭐) is chosen only from ready setups that follow the bias. Unconfirmed plans and counter-bias plans are never the best pick. If nothing is ready, the card says waiting is a valid decision.
- Tap a card to make it the chart / insights timeframe.
- 40+ new audit assertions, plus a 150-run random-data stress test (0 invalid level sets).

---
සිංහලෙන් කෙටියෙන්: MTF පිටුවේ තෝරපු හැම timeframe එකකටම Entry, SL, TP1/TP2/TP3 සහ RR වෙනම card එකකින් පෙනෙනවා. Levels වැරදි (SL වැරදි පැත්තේ, TP ආසන්නයි, RR 1:1ට අඩුයි) නම් අංක පෙන්වන්නේ නැහැ. ⭐ "Best timeframe" තෝරන්නේ bias එකට ගැළපෙන, සූදානම් setup එකක් තියෙනවා නම් විතරයි.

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

## v2.10 – Forecast reliability update (10 changes)
1. Track record uses non-overlapping signals only (one per horizon).
2. Walk-forward test: learn on the first 60 %, judge on the last 40 %; a rule that stopped working is flagged.
3. Calibration: Brier score vs. a 50/50 guess and per-probability bins.
4. Wilson 95 % interval decides "reliable" (its lower end must beat 50 %).
5. Market regime filter (efficiency ratio): ranging market = Neutral, no plan.
6. Independent inputs: volume flow (OBV), funding rate, BTC trend for altcoins (small capped nudge).
7. EWMA volatility + empirical fat-tailed 68 % / 95 % ranges.
8. Plan history replays the LIMIT order (fill rate, stop on fill candle, fees).
9. "Good plan" needs 30+ resolved setups, edge > 0.1R and Wilson low > break-even.
10. Forward-test log (localStorage): every forecast is saved and checked later; a signal that keeps failing live is muted; optional Telegram alert for high-quality plans only.

MTF page now loads 500 candles per timeframe. Run `npm test` (includes `tests/forecast-test.mjs`).

## v2.11 – "Timeframes all agree" strip
Above the coin search bar on the Multi-Timeframe page, the app scans the 12 hottest coins on the SAME timeframes you selected
and lists the ones where every usable timeframe agrees (all Bullish or all Bearish, at least 3 timeframes). Tap a coin to open it; ↻ rescans.
Results are cached for 5 minutes and the scan runs in the background (3 coins at a time, 300 candles per timeframe).

## v2.29.0: Forecast for the 11 market theories
- `js/theoryforecast.js`: every theory (Dow, Wyckoff, Elliott, AMT, SMC, Mean Reversion, Reflexivity, EMH, MPT, MSNR, Order Flow) is replayed on the coin's own history (no look-ahead, non-overlapping) to get a proven edge.
- MTF Forecast card: "Market Theories (11)" section with each vote + track record; the consensus nudges the score by at most ±0.12 and only by the proven edge. Toggle ON/OFF (default ON).
- Each theory page: new "🔮 Forecast · next 6 candles" card (same layout as the MTF card; odds 35%–65%, 50/50 without a proven edge).
- Fix v2.28.1: circular import (pages.js <-> theories.js) that kept the app on the loading screen.
- v2.29.2: the forecast cone (68% / 95% range, R / S, invalidation, Up/Down %) is now drawn on the chart of all 11 theory pages.

## v2.31.1
- MTF page: the 11 market theories sit in the same method chip list as All methods / SMC / ICT ... (plus a "11 Theories" consensus chip and an "11 Theories x Timeframe" matrix).
- Market Chart: the 11 theories are chart chips in the same list; each draws its own Entry / SL / TP and key levels.
- Market Chart: separate on/off chip for the forecast ladder (F-Entry, F-SL, F1, F2, F3).

### v2.55.2 known limitations (intentionally disclosed)

- Historical candle endpoints provide OHLCV, not historical bid/ask executions. Historical footprint rows therefore remain estimates; only the live Bybit tape can produce real Bid × Ask data while connected. This release does not label estimated history as real footprint.
- Order Flow session profile still aggregates the bars held by the live Order Flow store; it is not a full exchange-session historical profile loaded from all chart candles.
- API rate-limit and daily-usage counters remain process-memory based. On serverless deployments they are per instance; use a shared Redis/Upstash-compatible store for globally enforced quotas.
- Live exchange / browser end-to-end checks require a deployed environment and credentials and were not simulated in this local source build.


## v2.55.2 completion notes (important data limitations)

- Order Flow can seed the footprint and volume profile with Bybit public executed recent trades through `/api/trades`. These are real prints, not estimated candle allocations. The public endpoint is capped at 1,000 recent records and is **not a complete historical archive**; the UI explicitly discloses this. If the exchange does not return prints, no synthetic footprint is generated.
- Footprint bid/ask classification uses aggressor side from exchange trades (`Buy` lifts ask; `Sell` hits bid). Session POC/VAH/VAL and HVN/LVN are calculated from the available executed-trade rows. The existing live CVD remains a rolling 10-minute display, not an all-history CVD.
- Shared API and AI rate limits use Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured. When Redis is configured but unavailable the policy is fail-closed (503); when it is not configured at all, per-instance in-memory limits are used (v2.55.3; `REDIS_REQUIRED=1` makes that a 503 too); set `REDIS_FAIL_OPEN=1` only if you consciously accept bypassing shared protection during outages. `API_RATE_LIMIT` and `AI_RATE_LIMIT` tune per-IP minute limits; `AI_DAILY_LIMIT` sets the shared UTC daily AI quota.
- API keys and Redis tokens belong only in Vercel Project Settings → Environment Variables or a local ignored `.env`; never in `public/` files.
- Live exchange/browser E2E, provider quota, network recovery, and production Vercel/Redis tests require credentials and a deployed environment. They cannot be certified by offline unit tests. Do not interpret the test suite as proof of live exchange uptime.

## v2.55.2 maintenance update

- Hardened local rate limiting: forwarded client-IP headers are trusted only on Vercel; local/self-hosted requests use the socket peer address.
- Bybit recent-trade parsing now rejects unknown aggressor sides and non-finite timestamps/prices/sizes instead of classifying malformed sides as sells.
- Added regression tests for the shared limiter and recent-trade API response validation.
- The Bybit public recent-trade endpoint remains a capped recent window, not a complete historical trade archive. No missing trades are fabricated.
- Production shared rate limiting requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`; configure both in Vercel Environment Variables.

## v2.56.0 — Order Flow footprint
- Footprint (Bid × Ask) now shows numbers on candles that closed before the page was opened (real Binance futures aggTrades via `/api/trades-history`, marked `·h`; 1m–1H timeframes, up to 1 hour back).
- HVN bands with `volume | %` tags, heavy absorption rings, `ABSORPTION @ HVN` tag (HVN / ABS toggle buttons).
- New "Price Collects Liquidity" heatmap (live Bybit order book, 1s snapshots) under the footprint.

## v2.56.1
- Footprint shows up to 120 candles. Candles with real trades (live / Binance perp, falling back to Binance spot) carry `·h`; older candles carry an ESTIMATED footprint (`·e`, dashed) built from klines (taker buy/sell split). Estimates never feed the signal, profile or HVN.
- Liquidity heatmap: 5m / 15m / 1H / 4H / 12H / 1D windows and − / + / Auto zoom.


## v2.56.2
- Hardened live, historical and spot trade ingestion against malformed timestamps, non-finite prices/volumes and invalid aggressor sides.
- Hardened liquidation ingestion against malformed timestamps, non-finite prices/volumes and invalid liquidation-side flags.
- Added regression assertions proving invalid exchange payloads are rejected without mutating order-flow state.
- Preserved existing Order Flow UI, exchange feeds, analysis engines and all prior project features.


## v2.56.3 — Order Flow liquidity chart fix
- Fixed the Price Collects Liquidity heatmap toolbar: zoom-in / zoom-out no longer falls through to the timeframe handler with a null button.
- Improved mobile chart gestures: one-finger pan, two-finger pinch zoom with midpoint pan, and a page-scroll mode that does not also manipulate the chart.
- Added responsive redraw on container resize and chart cleanup on Order Flow remount / destroy.
- Preserved the live Bybit order-book snapshot source. The heatmap remains based on order-book data collected while the page is open; it does not fabricate historical resting orders.
- Full automated `npm test` suite passed in the local build environment. Live Bybit / Vercel / physical-device testing still requires deployment and a real browser/network.
