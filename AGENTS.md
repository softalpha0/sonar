# AGENTS.md — Sonar

Read this whole file before writing any code. It is the brief for building Sonar.
If something here conflicts with official docs (Solana Mobile, CoinGecko, Jupiter), the docs win: tell the owner what changed.

---

## 1. What we are building

**Sonar — your phone pings back what the market is doing.**

A native Android app (Expo / React Native) for the **Seeker Mobile Apps track** of the Long Tail hackathon (CoinGecko API x Superteam x Solana Mobile).

Three "senses", one shared core:

| Sense | What the user gets | Phone feature used |
|---|---|---|
| **Feel** (hero) | Pick a Solana token. The phone clicks and vibrates faster as live buying heats up, and gives a deep thud on big sells. One tap to buy or sell. | Haptics, audio, works with screen off / in pocket |
| **See** — two camera modes | **Token mode** (scan before you buy): scan a token QR code or paste an address → a plain-language safety report (liquidity, pool age, mint/freeze authority, top-holder concentration, recent sell pressure) with a verdict, then Buy or "Feel it first". **Price mode**: point the camera at a naira price (₦3,500 suya, fuel, a phone in a shop) → see it in SOL today, and what it would be worth now if that ₦ had gone into SOL on a chosen past date. One tap buys that amount of SOL. | Camera, QR scanning, on-device text recognition |
| **Wake** — two levels | **Alarm** (full-screen, rings through Do Not Disturb): a dump detected from live trades (big sell, liquidity pull, fast crash). **Alert** (normal push notification with a Swap action): a threshold the user set is crossed: price above/below, liquidity below, or top-10 holders above X%. | Foreground service, full-screen intent alarm, notification actions |
| **Pay** — STRETCH, build only if phases 0–6 are done by end of 12 Dec | A merchant shows a QR priced in naira; the customer scans it and pays with any token they hold; the merchant receives USDC (Jupiter ExactOut swap sent to the merchant's USDC account, signed through MWA). QR only, no NFC. | Camera, QR |

**Who it's for:** Solana traders who hold small, volatile tokens and can't stare at charts all day.

**Done statement:** A judge installs the APK, connects a wallet with Mobile Wallet Adapter, signs in, opens Feel on a live Solana token and hears/feels the trades, scans a token in See and reads its safety report, scans a ₦ price, sets a threshold alert, triggers a Wake alarm with the Replay button, and (on mainnet with a funded wallet) completes a Jupiter swap signed through MWA. Every screen showing CoinGecko data says "Data by CoinGecko API".

---

## 2. Hackathon rules (hard requirements — breaking any one = no prize)

1. **Native Android app**, scaffolded from an official template: `npx solana-mobile@latest create` → **Expo Kit Wallet** template. No web app, no PWA, no webview wrapper.
2. **Working wallet flow**: connect + sign through Mobile Wallet Adapter. Judges install the APK and test it with the **Fake Wallet** app. This flow must never break.
3. **CoinGecko API at the core**, and attributed wherever its data is shown (follow https://brand.coingecko.com/resources/attribution-guide). Use the text "Data by CoinGecko API" linked to coingecko.com/en/api.
4. **No API key in the APK or the repo.** The app talks only to our own proxy (`apps/proxy`). The proxy holds the CoinGecko key as a host secret.
5. Works against **mainnet** (Jupiter swaps are mainnet-only). Devnet is fine for the sign-in flow.
6. **Built from 1 Dec 2026.** All code in this repo is new.
7. Deadline: **15 Dec 2026, 23:59 UTC** (16 Dec 00:59 Lagos). Feature freeze: **13 Dec**.
8. Submission needs: public GitHub repo, APK on a GitHub Release linked from the README, demo video ≤ 3 min, README with setup steps, `.env.example`, a "How CoinGecko API is used" section, a "How Solana Mobile is used" section, 2–4 screenshots/GIFs.
9. Claimed integrations must actually work. Never write "uses X" in the README unless the code path runs.
10. No fabricated results. The Wake replay feature must be clearly labelled **"Replay"** and use recorded real data.

---

## 3. Working rules for the agent

The owner (Benjamin) is a beginner with Claude Code and works on **Windows / PowerShell**.

1. Work **one phase at a time** (section 8). At the end of each phase: explain in plain language what you did, show how to test it, wait for the owner to confirm it works, then commit.
2. **Git backup is mandatory**: commit + push after setup, after each feature, after important fixes, before big changes, and at the end of each session. Use descriptive commit messages (`feat(feel): map trade volume to click rate`). Verify each push succeeded.
3. **Secrets**: never commit keys. `.gitignore` covers `.env*` (except `.env.example`), keystores, `google-services.json` if used. Only `.env.example` with placeholder values is committed.
4. **One README**, created in the first hour and updated as features land. Do not create any other doc files unless the owner asks. (This AGENTS.md is the only exception.)
5. Give **full file contents** when showing code to the owner, not partial snippets.
6. Write the owner-facing text (README, app copy) in a plain, human voice. No hype words, no "seamless", "revolutionary", "leverage", "unlock".
7. Keep the project in a **short path** like `C:\dev\sonar` (Gradle on Windows breaks on long paths).
8. Node is v26 on the owner's PC. If Expo or Metro misbehaves, switch to Node 22 LTS with nvm-windows before debugging anything else.
9. Stuck for 30 minutes on one problem → stop, tell the owner, propose a simpler approach or a cut.
10. Use the installed MCP/skills: Solana Mobile skills, CoinGecko skill, CoinGecko MCP + Docs MCP. Check endpoint names and params in the CoinGecko docs before coding them.

---

## 4. Architecture

```mermaid
flowchart LR
  subgraph Phone["Android app (apps/mobile, Expo)"]
    UI[Feel / See / Wake screens]
    Engine[Sonar engine<br/>packages/shared]
    Audio[Audio + haptics]
    Cam[Camera + ML Kit OCR]
    FGS[Foreground service<br/>Notifee]
    MWA[Mobile Wallet Adapter]
  end

  subgraph Proxy["apps/proxy (Cloudflare Worker, Hono)"]
    Routes[Allow-listed routes]
    Cache[Edge cache 5–30s]
  end

  CG[(CoinGecko Pro API<br/>REST + WebSocket)]
  JUP[(Jupiter Swap API)]
  RPC[(Solana RPC)]
  Wallet[(Wallet app:<br/>Seeker wallet / Phantom / Fake Wallet)]

  UI --> Engine
  Engine --> Audio
  Engine --> FGS
  UI --> Cam
  UI -->|HTTPS, no key| Routes
  Routes --> Cache --> CG
  Routes --> JUP
  UI --> RPC
  UI --> MWA --> Wallet
```

### Why a proxy
The APK can be unpacked, so the CoinGecko key lives only in the Worker as a secret (`wrangler secret put COINGECKO_API_KEY`). The proxy exposes **only the routes below**, never a generic pass-through, so nobody can use our key for other things.

### Monorepo layout (npm workspaces)

```
sonar/
├─ apps/
│  ├─ mobile/            # Expo app from the Expo Kit Wallet template
│  └─ proxy/             # Cloudflare Worker (Hono) — CoinGecko + Jupiter proxy
├─ packages/
│  └─ shared/            # Types, heat scoring, dump detection, ₦ parsing (pure TS, unit tested)
├─ docs/                 # Screenshots and diagrams used by the README only
├─ evidence/             # Mainnet tx signatures + screenshots of real swaps
├─ .github/workflows/ci.yml
├─ .env.example
├─ AGENTS.md
└─ README.md
```

Tooling: TypeScript strict, ESLint, Prettier, Vitest for `packages/shared` and `apps/proxy`. CI runs lint + typecheck + tests on every push. README gets a CI badge.

---

## 5. Data sources

### 5.1 CoinGecko (via proxy only)

Base: `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`. Solana network id is `solana`. Verify each endpoint in the docs before using it.

| Used for | Endpoint | Notes |
|---|---|---|
| Token header (name, price, 24h change) | `/onchain/simple/networks/solana/token_price/{addresses}` | Batch up to the documented limit |
| Token safety (mint/freeze authority, GT score) | `/onchain/networks/solana/tokens/{address}/info` | Shown as "Safety" chip on Feel |
| Top holders concentration | `/onchain/networks/solana/tokens/{address}/top_holders` | Analyst plan; verify path |
| Main pool for a token | `/onchain/networks/solana/tokens/{address}/pools` | Pick highest `reserve_in_usd` |
| Live trades (Feel engine) | `/onchain/networks/solana/pools/{pool}/trades` | Poll every 3–5 s, dedupe by tx hash. **First check** whether the CoinGecko WebSocket has an onchain trades channel on the Analyst plan; if yes, use it from the proxy and stream to the app (SSE). If not, poll. |
| Liquidity (dump detection) | `/onchain/networks/solana/pools/{pool}` | `reserve_in_usd` sampled every 30 s |
| Mini chart on Feel | `/onchain/networks/solana/pools/{pool}/ohlcv/minute` (or `/second` if available) | Small sparkline |
| "Hot now" token picker | `/onchain/pools/megafilter?networks=solana&checks=no_honeypot&sort=h1_trending` | Analyst-only; filters out honeypots |
| SOL in NGN today (See) | `/simple/price?ids=solana&vs_currencies=ngn,usd` | |
| SOL in NGN on a past date (See) | `/coins/solana/history?date=DD-MM-YYYY` | `market_data.current_price.ngn` |

### 5.2 Solana

| Used for | Source |
|---|---|
| Connect, sign-in message, sign+send transactions | Mobile Wallet Adapter (already wired in the template) |
| Wallet's token holdings → quick-pick list in Feel | Solana RPC `getTokenAccountsByOwner` for both the Token program and Token-2022 |
| Swaps | Jupiter Swap API: quote → build swap tx for `userPublicKey` → sign and send through MWA. Check current Jupiter docs for the right base URL and version. Call it through the proxy so we can change it in one place. |
| Seeker bonus (optional, phase 7) | Detect SKR and the Seeker Genesis Token in the connected wallet; holders get "Pro" features (more watched tokens, custom alarm sound). Look up the official mint addresses from Solana Mobile docs and put them in config. Do not guess them. |

### 5.3 Proxy routes

All return JSON with a `source: "coingecko"` field where relevant, plus `asOf`.

| Route | Does |
|---|---|
| `GET /health` | Liveness |
| `GET /token/:mint` | Price + info + safety + main pool (combines 3 CG calls, cached 30 s) |
| `GET /token/:mint/holders` | Top holders summary (cached 5 min) |
| `GET /pool/:address/trades?after=<ts>` | New trades since timestamp (cached 3 s) |
| `GET /pool/:address/liquidity` | `reserve_in_usd` (cached 15 s) |
| `GET /pool/:address/ohlcv` | Sparkline data (cached 60 s) |
| `GET /hot` | Megafilter top 10 Solana pools, honeypots excluded (cached 60 s) |
| `GET /token/:mint/report` | Scan-before-you-buy report: info + holders + main pool + last trades combined, cached 30 s |
| `GET /fx/sol-ngn?date=DD-MM-YYYY` | Today's and historical SOL/NGN (historical cached 24 h) |
| `GET /fx/usdc-ngn` | USDC price in NGN (for Pay, stretch) |
| `GET /swap/quote` / `POST /swap/tx` | Pass-through to Jupiter with fixed allowed params (supports `swapMode=ExactOut` + `destinationTokenAccount` for Pay) |
| `POST /alerts` / `DELETE /alerts/:id` | Store user threshold alerts (KV), keyed by wallet address signed in |
| scheduled (cron every 1 min) | Check stored alerts against CoinGecko data; send push via Expo Push API with the stored Expo push token |

Rate limit per IP (simple in-memory or KV counter). CORS not needed (native app).

---

## 6. The Sonar engine (packages/shared)

Pure TypeScript functions with unit tests. No React imports.

### 6.1 Heat (Feel)
- Rolling **10-second window** of trades for the selected pool.
- `buyUsd`, `sellUsd`, `buyCount`, `sellCount` in the window.
- `heat = clamp(0..1, log10(1 + buyUsd) / log10(1 + refUsd))` where `refUsd` = 1% of pool liquidity (so heat is relative to the pool size, works for tiny and big tokens).
- **Click rate** = 1 to 12 clicks/second, linear in `heat`.
- **Pitch** goes up when buys dominate (`buyUsd / (buyUsd + sellUsd)`), down when sells dominate.
- Every single buy above `0.25% of liquidity` → extra sharp "ping" + short vibration.
- Every single sell above `0.5% of liquidity` → deep **thud** + long vibration.

### 6.2 Dump detection (Wake)
Fire a Wake alarm when any of these happens on a watched token:
1. One sell ≥ **3% of pool liquidity**.
2. Liquidity (`reserve_in_usd`) drops ≥ **30% within 5 minutes**.
3. Price drops ≥ **25% within 5 minutes**.
Thresholds live in one config object and are user-adjustable (Low / Medium / High sensitivity). Debounce: max one alarm per token per 10 minutes.

### 6.3 Naira parsing (See)
- From OCR text, find amounts like `₦3,500`, `N3500`, `NGN 3,500.00`, `3.5k`. Prefer the largest amount next to a currency marker. Let the user tap to pick if several are found, and always allow manual edit.
- `solToday = ngn / solNgnToday`
- `solThen = ngn / solNgnOnDate`, `worthNowNgn = solThen * solNgnToday`
- Show: "₦3,500 = 0.0016 SOL today. Put into SOL on 8 Dec 2025, it would be ₦X now (+Y%)."

### 6.4 Token safety report (See → Token mode)
Turn raw data into plain sentences and a verdict. Each check is Pass / Watch / Danger:

| Check | Danger if | Sentence example |
|---|---|---|
| Liquidity | < $10k in main pool | "Only $6,200 in the pool. A $500 sell moves the price a lot." |
| Pool age | < 24 h | "This pool is 3 hours old." |
| Mint authority | still active | "The creator can still print more tokens." |
| Freeze authority | still active | "The creator can freeze your tokens." |
| Top-10 holders | > 50% of supply | "10 wallets hold 71% of all tokens." |
| Sell pressure | sells > 65% of last-hour volume | "Sellers outnumber buyers 2 to 1 in the last hour." |
| Honeypot / GT score | flagged by CoinGecko | "CoinGecko flags this token as risky." |

Verdict: any Danger → **"Risky"** (red), any Watch → **"Careful"** (amber), else **"Looks OK"** (green). Always add: "This is data, not advice." Thresholds in one config object.

### 6.5 Threshold alerts (Wake → Alert level)
Types: `priceAbove`, `priceBelow`, `liquidityBelow`, `top10HoldersAbove`. Evaluated on the proxy cron (works even when the app is closed). Debounce one push per alert per 30 min. The push carries a "Swap" action that opens the swap sheet for that token.

### 6.6 Pay maths (STRETCH)
- Merchant enters ₦ amount → `usdcAmount = ngn / usdcNgn` (round up to 2 dp) → QR encodes a Solana Pay URL: `solana:<merchantWallet>?amount=<usdc>&spl-token=<USDC mint>&label=...&message=₦<ngn>`.
- Customer scans → parses the Solana Pay URL → picks a token from holdings → Jupiter quote with `swapMode=ExactOut`, output = USDC, `destinationTokenAccount` = merchant's USDC associated token account → sign & send via MWA. If the customer already pays in USDC, send a plain SPL transfer instead.

All of 6.1–6.6 get Vitest tests with fixed fixtures.

---

## 7. App screens and flows

```mermaid
stateDiagram-v2
  [*] --> Onboarding
  Onboarding --> Connect: Get started
  Connect --> SignIn: wallet connected (MWA)
  SignIn --> Home: message signed
  Home --> Feel
  Home --> See
  Home --> Wake
  Feel --> SwapSheet: Buy / Sell
  See --> Report: Token mode (QR or address)
  Report --> SwapSheet: Buy
  Report --> Feel: Feel it first
  See --> SwapSheet: Price mode, buy this in SOL
  See --> PaySheet: Merchant QR (stretch)
  Wake --> Alarm: dump detected (or Replay)
  Wake --> Push: threshold crossed
  Push --> SwapSheet: Swap action
  Alarm --> SwapSheet: Exit now
  SwapSheet --> Home: tx confirmed (link to Solscan)
  PaySheet --> Home: paid (link to Solscan)
```

| Screen | Content |
|---|---|
| **Onboarding** (3 cards) | "Feel the market", "See prices in SOL", "Wake before a dump". Permission asks happen later, in context. |
| **Connect / Sign in** | Template's MWA connect. Then sign a plain-text message ("Sign in to Sonar · {date} · {nonce}"). This is the judge-proof flow: it works with the Fake Wallet. |
| **Home** | Three big tiles (Feel, See, Wake) + "Hot now" list from `/hot`. |
| **Feel** | Token search/paste + holdings quick-pick + Hot list. Big pulsing ring whose speed = heat. Buy/sell counters, liquidity, safety chip, sparkline. "Listen in background" toggle (starts the foreground service). Buy/Sell buttons. Attribution line. |
| **See** | Camera view with a mode switch: **Token** / **Price** (/ **Pay** if built). Token: live QR scanning (any QR containing a Solana mint, a Solana Pay URL, or a Solscan/GeckoTerminal/Birdeye token link) + "Paste address" button. Price: tap to capture → OCR → amount chips → result card with date picker (default: 1 year ago) → "Buy ₦X of SOL". Attribution line. |
| **Report** | Verdict badge, the 7 checks as plain sentences, liquidity + pool age + holder bar, "Data, not advice" note, buttons: **Buy**, **Feel it first**, **Watch (add to Wake)**. Attribution line. |
| **Wake** | Two sections. **Alarms**: watched tokens with dump sensitivity, "Test alarm", **"Replay a real dump"** (plays a recorded trade sequence from `apps/mobile/assets/replays/*.json`, clearly labelled Replay). **Alerts**: create/delete threshold alerts (price above/below, liquidity below, top-10 holders above). Asks for notification permission here, in context. |
| **Pay** (stretch) | Merchant tab: enter ₦ → show QR. Customer: scanned from See → shows ₦ and USDC amount, pick token to pay with, quote, Confirm → MWA. |
| **Alarm** (full-screen) | Token, what happened ("Liquidity −42% in 3 min"), big **Exit now** and **Snooze** buttons. Rings + vibrates until handled. |
| **Swap sheet** | Jupiter quote (amount, price impact, route), slippage, Confirm → MWA sign & send → success with Solscan link. |

Design: dark, high-contrast, mobile-first, one obvious main action per screen, large tap targets, clear empty and error states ("No trades in the last minute — this token is quiet"). Haptics must respect a global mute toggle.

### Native pieces (needs a dev build, not Expo Go)
| Need | Library (verify current versions) |
|---|---|
| Audio clicks/thuds with low latency | `expo-audio` with preloaded short samples (or `react-native-sound` if latency is bad) |
| Vibration patterns | React Native `Vibration` (patterns) + `expo-haptics` for taps |
| Foreground service + full-screen alarm | `@notifee/react-native` with a foreground service and `fullScreenAction`. Android 13+: request `POST_NOTIFICATIONS`. Android 14+: `USE_FULL_SCREEN_INTENT` and the right `foregroundServiceType`. Add via Expo config plugin. |
| Camera + QR scanning | `expo-camera` (live barcode scanning for QR, capture still for OCR) |
| Push notifications for threshold alerts | `expo-notifications` (Expo push token sent to the proxy at sign-in) |
| OCR | `@react-native-ml-kit/text-recognition` on the captured image (on-device, no API key) |
| Storage | `expo-secure-store` for session, `@react-native-async-storage/async-storage` for settings |

---

## 8. Build phases (in this order — riskiest first)

Each phase ends with: owner tests on device/emulator → confirms → commit + push.

| # | Phase | Done when | Target |
|---|---|---|---|
| 0 | **Setup**: scaffold with `npx solana-mobile@latest create` (Expo Kit Wallet), move into `apps/mobile`, create monorepo, `.gitignore`, `.env.example`, README skeleton, CI. Build a dev APK and run it. | App runs on device/emulator; **connect + sign message works with the Fake Wallet**; first push to GitHub | Dec 8 |
| 1 | **Proxy**: Hono Worker with all routes in 5.3, key as secret, deployed to a public URL. | `curl <proxy>/token/<a real mint>` returns live data; no key anywhere in the repo | Dec 9 |
| 2 | **Feel engine + sound**: heat + thresholds in `packages/shared` with tests; trades polling; audio + vibration; ring animation. | Owner opens Feel on a busy token and hears/feels trades change | Dec 9 |
| 3 | **Swap**: swap sheet with Jupiter quote → tx → MWA sign & send. | A real small mainnet swap succeeds; signature saved in `evidence/` | Dec 10 |
| 4 | **Wake**: (a) foreground service watching tokens, dump detection, full-screen alarm, Exit now → swap sheet, Replay button; (b) threshold alerts stored on the proxy, cron check, Expo push with Swap action. | With screen locked, Replay fires the full-screen alarm; a test threshold alert arrives as a push with the app closed | Dec 11 |
| 5 | **See**: (a) Token mode: QR scan + paste → `/token/:mint/report` → Report screen; (b) Price mode: camera → OCR → ₦ parsing → result card → buy. Build (a) first. | Scanning a real token QR shows a correct report; a photo of a real price tag gives a correct SOL figure | Dec 11–12 |
| 6 | **Release**: signed release APK (`eas build -p android --profile preview` or local Gradle `assembleRelease`), GitHub Release, fresh install test on another device. | APK installs from the GitHub link and connect + sign works first try | Dec 12 |
| 7 | **Pay (STRETCH)**: only if phases 0–6 are done and pushed by end of Dec 12. Merchant QR + customer ExactOut swap to merchant USDC. Max 1 day; if it isn't working by end of Dec 13, remove it from the build and the README. | A real ₦-priced payment lands as USDC in a second wallet; signature in `evidence/` | Dec 13 |
| 8 | **Polish (freeze from Dec 13 evening)**: empty/error states, attribution on every data screen, Seeker SKR/Genesis perk if time, screenshots, README complete. | Rubric self-check passes (section 10) | Dec 13 |
| 9 | **Submit**: video, Superteam Earn form. | Submitted at least 24 h early | Dec 14 |

**Cut line if behind, in this order:** drop Pay → drop threshold alerts (keep the dump alarm) → Price mode becomes a "type a ₦ amount" screen → Wake drops the foreground service and only alarms while the app is open. Phases 0–3 and Token mode are never cut.

**Parking lot** (ideas for "what's next", don't build now): NFC tap to pay, home-screen widget, multiple pools per token, sharing a Sonar recording as a video, custom alarm sounds, Gap alarm for tokenized stocks while Wall Street is closed, dApp Store listing.

---

## 9. README (one file, keep it current)

Follow this order:
1. Name + one-line pitch
2. Demo video link + APK download link + proxy URL up top
3. Contents
4. Problem
5. What it does (the three senses, only features that actually work)
6. Try it (install APK → Fake Wallet → connect → sign → Feel a token → Replay a dump)
7. How it works (Mermaid architecture + flow + state diagrams from this file)
8. **How CoinGecko API is used** (endpoint table)
9. **How Solana Mobile is used** (MWA connect/sign, sign-and-send swaps, Seeker perks)
10. Guarantees table (no key in APK, no custody, user signs every tx, replay is labelled)
11. Verified on-chain evidence (mainnet swap signatures with Solscan links from `evidence/`)
12. Tech stack
13. Run it yourself (fresh-folder tested steps, Windows + macOS/Linux)
14. Testing
15. Project layout
16. Known limitations (honest)
17. Build log (dated, short)
18. Credits + "Data by CoinGecko API"

2–4 screenshots/GIFs in `docs/`.

---

## 10. Judging rubric self-check (run before submitting)

| Criterion | Check |
|---|---|
| Usefulness | Can a trader explain in one sentence why they'd keep Sonar on their phone next week? |
| CoinGecko data at work | Feel, Wake and See all break without CoinGecko data. Attribution on every data screen. |
| Execution | Fresh APK install → Fake Wallet connect + sign works. No crash on empty states, no network, or an unknown token. |
| Solana integration | MWA connect, sign-in, sign-and-send swaps; holdings read from chain; evidence tx links in README. |
| Design and demo | One main action per screen; video ≤ 3 min, opens with a person and a moment, not the team name. |
| Phone-only lens | Haptics/sound, camera (QR + OCR), full-screen alarm, push with actions — none of this works in a browser tab. |
| Originality | Pitch Sonar as one product with senses, never as "price alerts + token scanner + payments". Feel is the opening of the video. |
| Seeker bonus | SKR / Genesis Token perk if built; dApp Store-ready build. |

---

## 11. Environment variables

`.env.example` (committed, placeholders only):

```
# apps/mobile
EXPO_PUBLIC_PROXY_URL=https://your-worker.your-subdomain.workers.dev
EXPO_PUBLIC_SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
EXPO_PUBLIC_CLUSTER=mainnet-beta

# apps/proxy (set real values with `wrangler secret put`, never in files)
COINGECKO_API_KEY=replace_me
JUPITER_API_KEY=optional_replace_me
```

`EXPO_PUBLIC_*` values end up inside the APK, so they must never hold a secret.
