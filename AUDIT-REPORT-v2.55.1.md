# Crypto Analyzer PRO v2.55.1 — QA / Audit Report

Date: 2026-12-20

## Summary

- Preserved the existing application source and feature tree; no existing feature module, tab, or engine file was intentionally removed.
- Added Bybit executed recent-trade ingestion for the Order Flow page, transparent source/coverage metadata, trade-derived profile statistics, and an exhaustion heuristic.
- Added Upstash Redis REST-backed shared rate-limit and daily AI quota helpers. On Vercel, missing/unavailable Redis blocks protected requests with HTTP 503 by default. Local development uses a process-local fallback only.
- Updated service-worker cache and app version to 2.55.1.

## Automated test results

`npm test` — **PASS (exit code 0)**

The full package test command passed, including static checks, audit, forecast, MTF, scanner, SMC/ICT, Fibonacci, consensus, AI, Order Flow, footprint, and the added historical-profile test. Individual reported checks include:

- Static imports/exports and undefined-call check: PASS
- Legacy audit suite: PASS
- Forecast / calibration / strength / signal: PASS
- MTF context / chart / edge / data quality: PASS
- Scanner fixes v1/v2/v3: PASS
- SMC / MSNR / Fibonacci randomized checks: PASS
- AI provider / verification / fallback / plan tracking: PASS
- Order Flow engine / AI / UI / direction / lock / timeframe: PASS
- Footprint / key chart / nearest-level: PASS
- New historical-profile-v255 test: PASS

Node emitted existing `MODULE_TYPELESS_PACKAGE_JSON` warnings for browser ES modules. These are warnings, not test failures.

## Feature implementation and limitations

### Historical Bid × Ask footprint

- Live and fetched Bybit executed trades use aggressor side: Buy → Ask volume; Sell → Bid volume.
- The app seeds available recent Bybit trade prints into the same flow store used by the live WebSocket feed.
- No candle-volume estimates are substituted for missing trades.
- **Limitation:** Bybit public recent-trade API is capped (request max 1,000) and is not a complete historical trade archive. This release therefore does not claim full historical footprint coverage or full-history CVD. The UI and API response disclose this.
- Absorption and stacked imbalance were already present. A new three-bar delta-contraction exhaustion heuristic was added and is explicitly labelled as a heuristic, not a reversal guarantee.

### Volume Profile

- Trade-derived POC / VAH / VAL and HVN / LVN statistics are implemented for the currently available trade store.
- Session profile is shown in the Order Flow page. A fixed-range profile calculation helper is included and tested.
- **Limitation:** Complete historical and visible-range profile controls backed by a full exchange trade archive are not certified because the exchange public recent-trade endpoint does not provide complete archive coverage. Missing volume is not fabricated.

### Global Redis limits

- Shared Redis rate limiting is wired into the API handlers and AI endpoint using Upstash Redis REST.
- Shared daily AI quota uses Redis.
- Redis URL/token are not included in this ZIP. Production global behavior is not activated until the owner configures the environment variables in Vercel.
- Fail-closed behavior is the default on Vercel. Local development uses an in-memory fallback and is not globally shared.
- Provider request/error logs are emitted without logging API keys. Provider usage reporting remains bounded to request metadata; no provider billing dashboard API was tested.

### Live exchange / browser integration

Not run in this offline build environment:
- Live Bybit REST and WebSocket connectivity / trade validation
- Order-book snapshot/delta and reconnection under real network faults
- Vercel multi-instance Redis consistency with production credentials
- AI provider live calls and provider billing/quota checks
- Browser E2E, mobile device responsive checks, long-duration memory leak/performance tests

These are **NOT marked passed**. Run them after deployment with the relevant Bybit / Redis / AI credentials and real browsers/devices.

## Required environment variables

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `API_RATE_LIMIT` (optional, default 140 requests / IP / minute)
- `AI_RATE_LIMIT` (optional, default 10 AI requests / IP / minute)
- `AI_DAILY_LIMIT` (existing, shared UTC daily AI limit; default 300)
- `REDIS_FAIL_OPEN` (default 0; keep 0 for fail-closed behavior)
- Existing AI provider keys / model configuration documented in `.env.example`

Do not place secrets in `public/` or commit a populated `.env` file.

## Release decision

**Build and automated regression suite: PASS.**

**Full requested production completion: NOT CERTIFIED.** Complete historical executed-trade archive coverage, configured production Redis, and live browser/exchange integration evidence remain deployment/exchange-dependent. The application intentionally discloses these limits rather than presenting estimates or untested integrations as completed.
