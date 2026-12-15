# Sonar

Your phone pings back what the market is doing.

**[Watch the 3-min demo](https://youtu.be/DCrrVK4pYoA)**

[![CI](https://github.com/softalpha0/sonar/actions/workflows/ci.yml/badge.svg)](https://github.com/softalpha0/sonar/actions/workflows/ci.yml)

- **Status:** Submitted to the Solana dApp Store, in review.
- **Seeker perk:** SKR or Seeker Genesis Token holders get 30 alerts instead of 10, checked on mainnet.
- **Demo video:** [Watch the 3-min demo](https://youtu.be/DCrrVK4pYoA)
- **APK download:** [sonar-1.0.4.apk](https://github.com/softalpha0/sonar/releases/download/v1.0.4/sonar-1.0.4.apk) (77 MB, Android arm64; [release notes](https://github.com/softalpha0/sonar/releases/tag/v1.0.4))
- **Proxy URL:** `https://sonar-proxy.softalpha.workers.dev` (try [`/health`](https://sonar-proxy.softalpha.workers.dev/health) or [`/hot`](https://sonar-proxy.softalpha.workers.dev/hot))

| Feel                                                                                                                                             | Token page                                                                                                                                                            | Wake (Replay)                                                                                                                                                                          | Report + swap                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/feel-warm.png" width="200" alt="Feel: the ring reads Warm at 7.1 clicks per second, with buys, sells, liquidity and live trades"> | <img src="docs/token-page.png" width="200" alt="Token page for Tesla xStock: price, 24H chart, market cap, volume, liquidity, holders and the tokenized stock panel"> | <img src="docs/wake-replay.png" width="200" alt="Full-screen Wake alarm labelled Replay, recorded data: jim is dumping, price down 26 percent in 2 minutes, with Exit now and Snooze"> | <img src="docs/report-swap.png" width="200" alt="Safety report checks all passing, with the swap sheet showing Swap confirmed and a Solscan link"> |

Screenshots from the release build on a Samsung Galaxy A04s, 14 Dec 2026.

## Contents

1. [Problem](#problem)
2. [What it does](#what-it-does)
3. [Try it](#try-it)
4. [How it works](#how-it-works)
5. [How CoinGecko API is used](#how-coingecko-api-is-used)
6. [How Solana Mobile is used](#how-solana-mobile-is-used)
7. [Guarantees](#guarantees)
8. [Verified on-chain evidence](#verified-on-chain-evidence)
9. [Solana dApp Store](#solana-dapp-store)
10. [Tech stack](#tech-stack)
11. [Run it yourself](#run-it-yourself)
12. [Testing](#testing)
13. [Project layout](#project-layout)
14. [Known limitations](#known-limitations)
15. [Build log](#build-log)
16. [Credits](#credits)

## Problem

People who trade small, fast-moving Solana tokens can't watch a chart all day. By the time they look, the pump is over or the pool has been drained.

## What it does

Sonar turns live market data into things your phone can do: buzz, click, ring, and see.

Tested on a real phone (Samsung Galaxy A04s, Android 14) unless marked otherwise.

- **Feel.** Pick a Solana token (search, your wallet's tokens, the Hot list, or tokenized stocks like TSLAx and NVDAx). The phone clicks faster as buying heats up, pings on big buys and thuds on big sells. When nobody is trading, it goes quiet. It plays a few seconds behind the chain, at the trades' real spacing. Buy and Sell buttons open the swap sheet. Tap the token's name or the Safety chip for its full safety report; press and hold any token in a list to open the report without starting Feel.
- **Token page.** Tap a token anywhere for one page with its price, a 1H / 24H / 7D chart, market cap and FDV, 24 h volume, liquidity, holders, its website and socials, the safety verdict, your position if your wallet holds it, and Feel it, Buy, Sell and Watch. Tokenized stocks show the company, ticker and issuer.
- **See → Token.** Scan a token QR code (a mint, a Solana Pay link, or a Solscan, GeckoTerminal or Birdeye link) or paste an address. You get a verdict (Looks OK, Careful, Risky) and seven checks in plain sentences: liquidity, pool age, mint and freeze authority, top-10 holders, last-hour sell pressure, and CoinGecko's own score. Tokenized stocks also show who issues them. From the report you can open the token's main pool on GeckoTerminal, open it on Solscan, or copy its address.
- **See → Price.** Photograph a price in any of 20 currencies ($, €, £, ₦, ₹, ¥ and more). Sonar reads it on the phone, shows it in SOL today, and shows what that money would be worth now if it had gone into SOL 1 month to 3 years ago. One tap buys that much SOL. (Tested on the phone with naira and US dollar prices; the other currencies use the same code path.)
- **Wake → Alarms.** Watch tokens in a background service. A big sell, a liquidity pull or a fast crash fires a full-screen alarm over the lock screen, with Exit now and Snooze. "Replay a real dump" plays a recorded CoinGecko trade sequence and is labelled Replay.
- **Wake → Alerts.** Set price above/below, liquidity below or top-10 holders above. The proxy checks every minute and sends a push with a Swap button, even with the app closed. Holders of SKR or a Seeker Genesis Token can keep 30 alerts instead of 10 (checked in tests and on mainnet data, not yet with a real Seeker wallet in the app).
- **Wallet.** Connect and sign in with Mobile Wallet Adapter. Swaps use live Jupiter quotes and are signed in your own wallet.

## Try it

> **For judges**
>
> - Use the **Fake Wallet** or **Solflare**. Phantom does not connect on some phones (see Known limitations).
> - Connect + Sign in works with the Fake Wallet at no cost.
> - Swaps run on mainnet, so they need a real wallet with a little SOL. The Fake Wallet can sign but has no funds, so the swap won't land.
> - To test Wake without waiting for a real dump: **Wake → Replay a real dump**.

1. On an Android phone, install the **Fake Wallet** test wallet from Solana Mobile (or a real wallet such as Solflare; Phantom did not connect on our test phone, see Known limitations).
2. Download [sonar-1.0.4.apk](https://github.com/softalpha0/sonar/releases/download/v1.0.4/sonar-1.0.4.apk) and open it. Allow installs from your browser if Android asks.
3. On first open, swipe through the three cards, then tap **Connect wallet** (pick your wallet and approve) and **Sign in** (your wallet signs a short message; it costs nothing). You land on **Home**.
4. **Feel** → search `WIF` → tap dogwifhat. Turn the volume up: the phone clicks faster as buying heats up and thuds on big sells. Try a tokenized stock from the **Stocks** list too.
5. **See** → point the camera at a token QR code, or paste an address, for the safety report. Switch to **Price** and photograph a price in any currency ($, €, £, ₦ …).
6. **Wake** → **Start Replay**, then lock the phone. About a minute later a full-screen alarm rings over the lock screen, labelled "Replay · recorded data". Tap Snooze.
7. Optional: **Wake** → **Alerts** → sign in and set a price alert. It arrives as a notification with a Swap button, even with the app closed.

The release is signed with Sonar's own key. Certificate SHA-256: `F9:5E:01:D1:63:82:3E:37:4B:66:F1:85:38:0B:51:22:6D:24:60:7D:BD:C5:23:6D:F8:D6:45:2F:AD:7C:D9:5A`.

## How it works

The phone never talks to CoinGecko directly. It calls our own proxy, a small Cloudflare Worker that holds the CoinGecko key as a secret and only answers a fixed list of routes. The maths that turns trades into clicks, alarms and safety verdicts lives in `packages/shared` as plain TypeScript, so the app and the proxy use the same code and it is unit tested.

```mermaid
flowchart LR
  subgraph Phone["Android app (apps/mobile, Expo)"]
    UI[Feel / See / Wake screens]
    Engine[Sonar engine<br/>packages/shared]
    Audio[Audio + haptics]
    Cam[Camera + ML Kit OCR]
    FGS[Foreground service]
    MWA[Mobile Wallet Adapter]
  end

  subgraph Proxy["apps/proxy (Cloudflare Worker, Hono)"]
    Routes[Allow-listed routes]
    Cache[In-memory cache 3 s – 24 h]
    Cron[Cron every minute:<br/>threshold alerts]
  end

  CG[(CoinGecko Pro API)]
  JUP[(Jupiter Swap API)]
  RPC[(Solana RPC)]
  Wallet[(Wallet app:<br/>Seeker wallet / Phantom / Fake Wallet)]
  Expo[(Expo Push API)]

  UI --> Engine
  Engine --> Audio
  Engine --> FGS
  UI --> Cam
  UI -->|HTTPS, no key| Routes
  Routes --> Cache --> CG
  Routes --> JUP
  Cron --> CG
  Cron --> Expo
  UI --> RPC
  UI --> MWA --> Wallet
```

### Proxy routes

| Route                                               | What it returns                                                                                                                                                                             | Cache       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `GET /health`                                       | Liveness, and whether the key and KV are configured (never the key itself)                                                                                                                  | none        |
| `GET /token/:mint`                                  | Name, price, 24 h change, main pool, safety fields                                                                                                                                          | 30 s        |
| `GET /token/:mint/holders`                          | Top 10 holders and their combined share                                                                                                                                                     | 5 min       |
| `GET /token/:mint/report`                           | Scan-before-you-buy report: 7 checks in plain sentences + verdict                                                                                                                           | 30 s        |
| `GET /token/:mint/page`                             | Token page in one call: price, 24 h change, market cap, FDV, 24 h volume, liquidity, holders, website and socials (http(s) links and handles only), safety verdict, main pool, stock issuer |
| `GET /pool/:address/trades?after=<ms>&token=<mint>` | New trades since a time, oldest first                                                                                                                                                       | 3 s         |
| `GET /pool/:address/liquidity`                      | `reserve_in_usd`                                                                                                                                                                            | 15 s        |
| `GET /pool/:address/ohlcv?timeframe=minute\|second` | Last 60 candles for the sparkline                                                                                                                                                           | 60 s        |
| `GET /pool/:address/ohlcv?range=1h\|24h\|7d`        | Token page chart: 60 one-minute, 96 fifteen-minute or 168 hourly candles, quiet intervals padded (`include_empty_intervals`) so each tab spans its full window                              |
| `GET /hot`                                          | Top 10 trending Solana pools in the last hour: honeypots, dead pools and duplicate tokens removed                                                                                           | 60 s        |
| `GET /search?q=<name, symbol or address>`           | Find Solana tokens, one pool per token                                                                                                                                                      | 60 s        |
| `GET /tokens?mints=<a,b,...>`                       | Name, symbol, logo and price for up to 50 mints in one call (wallet holdings)                                                                                                               | 30 s        |
| `GET /fx/sol?vs=usd&date=YYYY-MM-DD`                | SOL in one of 20 currencies today and on a past date                                                                                                                                        | 60 s / 24 h |
| `GET /fx/sol-ngn?date=DD-MM-YYYY`                   | SOL in naira (kept for the 1.0.0 app)                                                                                                                                                       | 60 s / 24 h |
| `GET /fx/usdc-ngn`                                  | USDC in naira (used by the unfinished Pay feature on the `pay-wip` branch, not in this build)                                                                                               | 60 s        |
| `GET /swap/quote`                                   | Jupiter quote, fixed allowed params (`ExactIn` or `ExactOut`)                                                                                                                               | none        |
| `POST /swap/tx`                                     | Jupiter swap transaction for the user to sign (optional `destinationTokenAccount`)                                                                                                          | none        |
| `GET/POST /alerts`, `DELETE /alerts/:id`            | The signed-in wallet's threshold alerts                                                                                                                                                     | none        |
| `PUT /push-token`                                   | Stores the phone's Expo push token for that wallet                                                                                                                                          | none        |
| `GET /seeker`                                       | Whether the signed-in wallet holds SKR or a Seeker Genesis Token, and its alert limit (10 or 30)                                                                                            | 1 h         |
| `GET /stocks`                                       | The largest tokenized stocks that have a Solana token, with issuer                                                                                                                          | 6 h         |
| cron, every minute                                  | Checks every alert against CoinGecko, sends a push with a Swap action                                                                                                                       | —           |

Alert routes need a wallet sign-in: the app signs `Sign in to Sonar · {ISO date} · {nonce}` with Mobile Wallet Adapter and sends the wallet, the message and the signature as headers. The proxy checks the ed25519 signature and that the message is less than 30 days old. No passwords, no session database.

## How CoinGecko API is used

Every number Sonar shows comes from the CoinGecko Pro API, through the proxy. Endpoint names and response shapes were checked against the CoinGecko docs.

| Sonar feature                                                                     | CoinGecko endpoint                                                                                                                            | Proxy route                           |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Token header (price, 24 h change)                                                 | `/onchain/simple/networks/solana/token_price/{addresses}`                                                                                     | `/token/:mint`                        |
| Safety (mint/freeze authority, honeypot, GT score, top-10 share)                  | `/onchain/networks/solana/tokens/{address}/info`                                                                                              | `/token/:mint`, `/token/:mint/report` |
| Top holders                                                                       | `/onchain/networks/solana/tokens/{address}/top_holders`                                                                                       | `/token/:mint/holders`                |
| Main pool (highest `reserve_in_usd`)                                              | `/onchain/networks/solana/tokens/{address}/pools`                                                                                             | `/token/:mint`, `/token/:mint/report` |
| Live trades for Feel, sell pressure for the report                                | `/onchain/networks/solana/pools/{pool}/trades`                                                                                                | `/pool/:address/trades`               |
| Liquidity for dump detection                                                      | `/onchain/networks/solana/pools/{pool}`                                                                                                       | `/pool/:address/liquidity`            |
| Sparkline                                                                         | `/onchain/networks/solana/pools/{pool}/ohlcv/{minute\|second}`                                                                                | `/pool/:address/ohlcv`                |
| Token page: market cap, FDV, 24 h volume, liquidity                               | `/onchain/networks/solana/tokens/{address}`                                                                                                   |
| Token page: holders, website, X, Telegram, Discord                                | `/onchain/networks/solana/tokens/{address}/info`                                                                                              |
| Token page chart (1H / 24H / 7D)                                                  | `/onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour}` with `aggregate` 1 / 15 / 1 and `include_empty_intervals=true`                   |
| "Hot now" list                                                                    | `/onchain/pools/megafilter?networks=solana&checks=no_honeypot&include_unknown_honeypot_tokens=true&reserve_in_usd_min=50000&sort=h1_trending` | `/hot`                                |
| Token search on Feel                                                              | `/onchain/search/pools?network=solana`                                                                                                        | `/search`                             |
| Names and prices of wallet holdings                                               | `/onchain/networks/solana/tokens/multi/{addresses}`                                                                                           | `/tokens`                             |
| SOL in the price's currency today                                                 | `/simple/price?ids=solana&vs_currencies={currency},usd`                                                                                       | `/fx/sol`                             |
| SOL in that currency on a past date                                               | `/coins/solana/history?date=YYYY-MM-DD`                                                                                                       | `/fx/sol?date=`                       |
| USDC in naira (unfinished Pay feature on the `pay-wip` branch, not in this build) | `/simple/price?ids=usd-coin&vs_currencies=ngn`                                                                                                | `/fx/usdc-ngn`                        |
| Threshold alerts (cron)                                                           | `token_price` (batched, with `total_reserve_in_usd`) + `tokens/{address}/info`                                                                | scheduled                             |
| Stocks list on Feel                                                               | `/rwas/markets?asset_type=stock` + `/rwas/{id}?tokens=true` (Solana address and issuer of each stock token)                                   | `/stocks`                             |
| Issuer panel on the report for a stock token                                      | same RWA data, looked up by mint                                                                                                              | `/token/:mint/report`                 |

Status: the proxy is deployed and every route above has been called against the live CoinGecko API, besides the tests with mocked responses.

Every screen that shows CoinGecko data carries the line "Data by CoinGecko API", linked to https://www.coingecko.com/en/api.

## How Solana Mobile is used

- **Connect and sign in** with Mobile Wallet Adapter (from the Expo Kit Wallet template). Signing a short message proves the wallet to the proxy for alerts; it is not a transaction. Tested with the Fake Wallet.
- **Swaps** are built by Jupiter through the proxy, then signed and sent by your wallet through Mobile Wallet Adapter. Quotes are tested on the phone; no real swap has been sent yet.
- **Holdings** are read from Solana RPC (`getTokenAccountsByOwner`, Token and Token-2022) for Feel's "Your tokens" list.
- **Seeker perk:** if the signed-in wallet holds SKR (mint `SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`, from the [Solana Mobile docs](https://docs.solanamobile.com/solana-mobile-stack/skr)) or a Seeker Genesis Token (checked with Solana Mobile's `@solana-mobile/skr-genesis-token` package), Wake shows a Seeker badge and the wallet can keep 30 threshold alerts instead of 10. The proxy decides this against the wallet that signed in, never the app.

## Guarantees

| Guarantee                     | How                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------- |
| No API key in the APK or repo | The app only talks to our proxy; the key is a Worker secret                      |
| No custody                    | Sonar never holds keys or funds; every transaction is signed in your wallet      |
| You sign every transaction    | Swaps go through Mobile Wallet Adapter                                           |
| Replay is labelled            | The recorded dump replay is always shown as "Replay" and uses recorded real data |

## Verified on-chain evidence

Real swaps sent from the Sonar release APK on a phone, checked on chain with `getTransaction`. Details in [`evidence/`](evidence/).

| Date (UTC)         | Swap                                                                 | Wallet                                                    | Result                  | Transaction                                                                                                                       |
| ------------------ | -------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 14 Dec 2026, 10:20 | 0.01 SOL → 5.077 WIF via Jupiter v6 (Feel → Buy)                     | Solflare 2.34.0 on Android, through Mobile Wallet Adapter | Success, slot 481373773 | [4ouCZU…9GJpZPfC](https://solscan.io/tx/4ouCZUknz2LUGLYDLUg3W7a5wuaLsD1b5JUkGPSdRGxU3riV17R3LqWd2mH9QHoLYgubh3oUC82HkogS9GJpZPfC) |
| 14 Dec 2026, 14:06 | 0.01 SOL → 308.34 Punch via Jupiter v6 (safety report → Buy, v1.0.3) | Solflare on Android, through Mobile Wallet Adapter        | Success, slot 481436715 | [5EBhuQ…L37a49ag](https://solscan.io/tx/5EBhuQYbEUyv5jRxmaYtPhb6s6NEx1PL3UByuLZysCJ5K3DVZYaLPtosgiZk9nr2jSxhmuUoayMP6PP6L37a49ag) |

## Solana dApp Store

Sonar is submitted to the Solana dApp Store and is in review.

v1.0.3 was rejected because the wallet prompt showed github.com; fixed in v1.0.4 and resubmitted.

|           |                       |
| --------- | --------------------- |
| Version   | 1.0.4 (versionCode 5) |
| Package   | `com.softalpha.sonar` |
| Submitted | 15 Dec 2026           |
| Status    | In Review             |

The App NFT was minted on mainnet from the publisher wallet. The APK is the same file as the [v1.0.4 GitHub release](https://github.com/softalpha0/sonar/releases/tag/v1.0.4), signed with the release key.

![Sonar v1.0.3 in review on the Solana dApp Store](docs/dapp-store-in-review.png)

Store pages: [website](https://softalpha0.github.io/sonar/) · [privacy policy](https://softalpha0.github.io/sonar/privacy.html) · [terms of use](https://softalpha0.github.io/sonar/terms.html)

## Tech stack

- Android app: Expo / React Native, Mobile Wallet Adapter
- Proxy: Cloudflare Worker with Hono
- Engine: pure TypeScript in `packages/shared`
- Tooling: TypeScript (strict), ESLint, Prettier, Vitest, GitHub Actions

## Run it yourself

You need Node 22 LTS (or newer) and Git. The Android app also needs Android Studio / the Android SDK and a phone or emulator with a Mobile Wallet Adapter wallet (the Fake Wallet app works).

```bash
git clone https://github.com/softalpha0/sonar.git
cd sonar
npm install
npm run check          # lint + typecheck + all tests
```

### Proxy (Cloudflare Worker)

```bash
cd apps/proxy
# Local dev: put your key in apps/proxy/.dev.vars (git-ignored), one line:
#   COINGECKO_API_KEY=your_key_here
npx wrangler dev                      # http://localhost:8787/health

# Deploy (needs a free Cloudflare account):
npx wrangler login
npx wrangler kv namespace create ALERTS   # paste the id into wrangler.toml
npx wrangler secret put COINGECKO_API_KEY
npx wrangler deploy
```

On Windows PowerShell the same commands work; use `cd apps\proxy`.

### Android app

```bash
cd apps/mobile
npm run android        # builds a dev build and installs it (Expo Go does not support MWA)
```

Copy `.env.example` to `apps/mobile/.env` and set `EXPO_PUBLIC_PROXY_URL` to your proxy URL. `EXPO_PUBLIC_*` values end up inside the APK, so never put a secret there.

**Building on Windows** needs two extra steps, because React Native's generated C++ files have paths longer than Windows' 260-character limit:

1. Turn on long paths (PowerShell as Administrator), then restart:
   `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`
2. Install CMake 3.31.6 into the Android SDK (Gradle does not download it on its own): Android Studio → SDK Manager → SDK Tools → CMake 3.31.6, or with the command-line tools: `sdkmanager "cmake;3.31.6"`. The app is set to use it by `apps/mobile/plugins/with-cmake-version.js`.

A first build downloads the Android NDK and other tools and needs about 12 GB of free disk space. To build only for a real phone (faster):

```bash
cd apps/mobile
npx expo prebuild --platform android
cd android && ./gradlew app:assembleDebug -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
cd .. && npx expo start --dev-client
```

**Push notifications for threshold alerts (optional).** The app builds and runs without this; alerts are then saved but no push arrives. To get pushes in your own build:

1. Expo project: `npx eas-cli login`, then in `apps/mobile` remove `owner` and `extra.eas.projectId` from `app.json` (they point at our project) and run `npx eas-cli init`.
2. Firebase: create a project at console.firebase.google.com, add an Android app with package `com.softalpha.sonar` (or your own package name), download `google-services.json` into `apps/mobile/`. It is gitignored; `app.config.js` adds it to the build only when the file is there.
3. Let Expo deliver through your Firebase: Firebase → Project settings → Service accounts → Generate new private key, then upload that file at expo.dev → your project → Credentials → Android → FCM V1 service account key. Delete the downloaded key afterwards and never commit it.
4. Run `npx expo prebuild --platform android` and build again.

## Testing

```bash
npm install
npm run check   # lint + typecheck + tests
```

- `packages/shared`: 127 tests. Heat and click rate, ping/thud cues, trade de-duplication, dump detection (big sell, liquidity pull, price crash, sensitivity, debounce), price parsing in 20 currencies from real-looking OCR text (price tags, fuel pump, menu boards, receipts), SOL then-vs-now maths, the 7-check safety report and verdicts, threshold alerts and debounce, Solana Pay URLs, base units, base58, QR/link parsing.
- `apps/proxy`: 54 tests with `fetch` mocked to return responses shaped like the CoinGecko docs. They check every route, that the key is sent only as a header and never echoed back, caching, 404/429/503 handling, Jupiter param allow-listing, wallet signature checks on alerts, and the cron (push with Swap action, 30 min debounce).
- CI runs lint, format check, typecheck and tests on every push.

## Project layout

```
sonar/
├─ apps/
│  ├─ mobile/      # Expo app (Expo Kit Wallet template)
│  └─ proxy/       # Cloudflare Worker (Hono): CoinGecko + Jupiter proxy
├─ packages/
│  └─ shared/      # Engine: heat, dump detection, price parsing, safety report
├─ docs/           # Screenshots and diagrams for this README
├─ evidence/       # Mainnet tx signatures and screenshots
└─ .github/workflows/ci.yml
```

## Known limitations

- Tested on one phone so far (Samsung Galaxy A04s, Android 14), with the Fake Wallet and Solflare. Two real mainnet swaps so far, SOL → WIF and SOL → Punch (see Verified on-chain evidence).
- Phantom 26.46.0 does not connect on our test phone (Samsung Galaxy A04s). Phone logs show Phantom receives Sonar's request but only reaches it after its own start-up (up to 20 seconds on this phone), and then does not complete the local connection before the Mobile Wallet Adapter library's fixed 30-second limit. That limit is inside Solana Mobile's Android library, not in Sonar. The Fake Wallet connects every time; Sonar now shows a plain message with Try again instead of the raw Java error.
- The alarm turning the screen on over the lock screen depends on Android allowing full-screen notifications for Sonar; on Android 14 some phones turn this off by default (Wake has a button to open the setting).
- Threshold alert pushes need Firebase in the build (`google-services.json`, not in the repo). Our build has it; a fresh clone builds without pushes until you add your own (see Run it yourself).
- The Seeker check uses the public Solana RPC from the proxy, which rate-limits; when it is busy the alert limit stays at 10 for that request and the app says so.
- The stocks list covers the 30 largest tokenized stocks by market cap that have a Solana token. The issuer panel only appears for those.
- Live trades are polled every few seconds. CoinGecko does offer a WebSocket trades channel (`OnchainTrade`), but relaying it from a Worker needs a Durable Object, so polling comes first.
- The proxy cache is per Worker instance (in memory), because the Cloudflare Cache API does nothing on `*.workers.dev` URLs.
- Sell pressure in the report is computed from the latest 300 trades in the main pool. On a very busy token that can cover less than the full hour.
- "Top 10 holders" uses CoinGecko's figure, which can include pool and burn accounts, so it can look worse than it is.
- Sign-in proofs are valid for 30 days and are not single-use.
- Price mode guesses ambiguous signs: `$` is read as US dollars, `¥` as yen, `R` as rand. Tap the right currency if the guess is wrong.

## Build log

- **8 Dec 2026** — Monorepo set up: npm workspaces, TypeScript strict, ESLint, Prettier, Vitest, CI.
- **8 Dec 2026** — Mobile app scaffolded with `npx solana-mobile@latest create mobile --template expo-kit-wallet` (Expo SDK 58, React Native 0.88, @solana/kit, MWA). Renamed to Sonar (`com.softalpha.sonar`, dark theme). Not built yet: needs a device.
- **8 Dec 2026** — `packages/shared`: the Sonar engine (AGENTS.md section 6) with 72 passing tests.
- **8 Dec 2026** — `apps/proxy`: every route from AGENTS.md section 5.3, alerts in KV, cron, Expo push. 33 passing tests. `wrangler deploy --dry-run` bundles it (87 KB); not deployed.
- **8 Dec 2026** — Proxy tested live with `wrangler dev` and a real key: `/health`, `/token/:mint`, `/token/:mint/report`, `/pool/:address/trades`, `/pool/:address/liquidity` and `/fx/sol-ngn` all return live CoinGecko data.
- **8 Dec 2026** — Fixed `/hot` returning no pools. Megafilter's `no_honeypot` check dropped every token whose honeypot status is "unknown" (most Solana tokens); now sends `include_unknown_honeypot_tokens=true`. `/hot` also drops pools under $50k reserve or $5k volume in the last hour (reserve filtered by CoinGecko, 1-hour volume in the Worker), keeps one pool per token (the deepest), and reads page 2 if fewer than 10 are left. Verified live.
- **8 Dec 2026** — Proxy deployed to Cloudflare at `https://sonar-proxy.softalpha.workers.dev` with the `ALERTS` KV namespace, the CoinGecko key as a Worker secret, and the every-minute alerts cron. Verified live: `/health`, `/token/:mint` ($WIF), and `/hot` (10 distinct tokens, all above the reserve and 1-hour volume floors).
- **8 Dec 2026** — Proxy: added `/search` (find a token by name for Feel) and `/tokens` (names and prices for a wallet's holdings in one call). Verified live.
- **8 Dec 2026** — Feel (Phase 2) written: token picker (search, paste, wallet holdings from Solana RPC for Token and Token-2022, Hot list), trade polling every 4 s with dedupe, playback at the measured feed delay, heat from the shared engine, clicks at 1–12 per second with pitch following the buy share, ping on big buys, thud on big sells, matching vibration, pulsing ring, buy/sell counters, liquidity, safety chip, sparkline, global mute. `npm run check` passes and the Android bundle builds; **not yet tested on a phone**.
- **8 Dec 2026** — Swap sheet (Phase 3) written: Buy/Sell on Feel open a Jupiter quote (amount, minimum received, price impact, route, 0.5/1/3% slippage), Confirm builds the transaction on the proxy, the wallet signs and sends it through Mobile Wallet Adapter, then the app waits for confirmation and links to Solscan. Price impact over 1% warns, over 5% asks twice. Proxy quote verified live (0.01 SOL to $WIF via Raydium); **no swap sent yet**, that needs the phone and a funded wallet.
- **8 Dec 2026** — Fixed the template starting on devnet with Mainnet disabled (no RPC URL), which would have blocked every swap. The app now starts on the network in `EXPO_PUBLIC_CLUSTER` and introduces itself to wallets as "Sonar".
- **8 Dec 2026** — See → Token mode (Phase 5a) written: live QR scanning (token address, Solana Pay token link, or a Solscan / GeckoTerminal / Birdeye / Dexscreener / Jupiter link) or paste, then a Report screen with the verdict, the seven checks as sentences, liquidity, pool age, a top-10 holder bar, and Buy / Feel it first / Watch. `/token/:mint/report` now includes decimals (verified live). Bundle builds; not yet tested on a phone.
- **8 Dec 2026** — Wake (Phase 4) written. **Alarms:** a foreground service (Notifee, `specialUse` type so Android 14 does not stop it after 3 minutes) checks each watched token's trades every 15 s and liquidity every 30 s with the shared dump detector, at Low / Medium / High sensitivity, at most one alarm per token per 10 minutes. An alarm is a full-screen notification that rings our own alarm sound through Do Not Disturb and opens the Alarm screen over the lock screen, with Exit now (opens a sell) and Snooze. **Replay a real dump** plays 210 real CoinGecko trades recorded from jim / SOL on 8 Dec 2026 (price −26% in 2 minutes, stayed down) at 3x speed through the same detector; it is labelled "Replay · recorded data" everywhere, and a test checks every shipped replay really triggers the detector. Test alarm is labelled as a test. **Alerts:** sign in once (the wallet signs a message, no transaction), then create or delete price above / below, liquidity below and top-10 holders above alerts on the proxy; tapping the push opens the token's Report with the alert and Buy / Sell. Push needs an EAS project id and Firebase in the build (not set up yet); without them the app says so instead of failing. Bundle builds; **not yet tested on a phone**.
- **8 Dec 2026** — See → Price mode (Phase 5b) written: a Token / Price switch on See; take a photo of a naira price, read it on the phone with Google ML Kit (a small local Expo module, Latin script only, no network, no key), pick from the amounts found or type one, compare with 1 month / 6 months / 1 year / 3 years ago using CoinGecko's SOL/NGN today and on that date, and buy that much SOL with USDC through the swap sheet. Live check of the numbers: ₦82,221 per SOL today, ₦191,489 on 8 Dec 2025. Bundle builds; **the OCR module is not compiled yet**, that happens in the first Android build.
- **9 Dec 2026** — First build on a phone (Samsung Galaxy A04s, Android 14). The first two Windows builds failed: a C++ file path of 328 characters (Windows allows 260), then a missing CMake. Fixed by turning on Windows long paths and building the app's C++ with CMake 3.31.6, whose ninja supports long paths. Notifee and the on-device OCR module both compile. The app installs, starts on Mainnet and shows the Connect Wallet screen; Fake Wallet is installed.

- **9 Dec 2026** — Phone test with the Fake Wallet, all passed: connect and sign a message; Feel on $WIF (clicks, vibration, chart); Wake Replay with the phone locked (the screen lit up, the alarm rang and vibrated, Snooze stopped it); See Token mode (QR scan and paste both open the report, Watch works); See Price mode (read ₦3,500 from a photo, SOL today and on past dates); the swap sheet (live Jupiter quote, Price mode fills in the USDC amount). Two bugs found and fixed on the way: Notifee rejected the alarm's vibration pattern, and snoozing sent the tab navigation into a loop, so the alarm is now a full-screen layer instead of a hidden tab page.

- **9 Dec 2026** — Push setup: EAS project linked, Firebase added to the build (its file stays out of git), FCM key uploaded to Expo by the owner. New app icon and splash (a ping: dot and three fading rings). OCR amount chips skip numbers over 8 digits (barcodes, phone and order numbers) unless ₦, N or NGN is next to them. Seeker perk on the proxy (SKR or Seeker Genesis Token → 30 alerts instead of 10, badge in Wake), checked live on mainnet. Tokenized stocks: a Stocks list in Feel and an issuer panel on the report, from CoinGecko's RWA endpoints, checked live (20 stocks, mostly xStocks). Local Gradle builds capped at 2 workers and a 2 GB heap after the PC overheated. Phone test, all passed: a threshold alert push arrived with the app closed and its Swap button opened the token's report; the new icon and splash show; the Stocks list loads and the report shows the issuer panel for TSLAx; the Seeker line shows the alert count (the Fake Wallet holds no SKR or Genesis Token, so no badge; the badge itself is untested on a real Seeker wallet).

- **9 Dec 2026** — Signed release APK (version 1.0.0, arm64, 77 MB), built locally and signed with Sonar's own key, which lives outside the repo. The first release build crashed on launch: Expo's template turns on R8 code shrinking, which removed a WorkManager class Notifee loads by name. Shrinking is now off for release builds. On the phone, from a fresh install with no dev server: Fake Wallet connect and sign, Feel on $WIF, and the Wake Replay alarm over the lock screen all work.

- **9 Dec 2026** — Published [v1.0.0 on GitHub Releases](https://github.com/softalpha0/sonar/releases/tag/v1.0.0) with the signed APK; the README links to it.
- **9 Dec 2026** — Navigation fixes from phone testing (in the next build, not in 1.0.0): a "‹ Tokens" link and a "Change token" button on the live Feel view, and Android back returns to the token list and stops the sound, vibration and polling. The swap sheet has a Close button. The safety report always has See underneath it, so back works even when it was opened from a push alert.
- **9 Dec 2026** — More phone fixes for the next build: money in stat tiles and lists is short and on one line ($206.6K, not $206,626 wrapping), and Feel is silent and says "Quiet" when nothing traded in the last 10 seconds (it used to tick once a second).
- **9 Dec 2026** — First-run onboarding (three cards, then connect and sign in with Mobile Wallet Adapter) and a Home screen with the three senses and the Hot list. Wallet test tools moved under Settings. Version 1.0.1 (versionCode 2).
- **9 Dec 2026** — Price mode works in any of 20 currencies, not only naira: the currency comes from the sign in the photo ($, €, £, ₦, ₹, ¥, R$ …) or the currency row, and the proxy has a new `/fx/sol?vs=` route (allow-listed). Dot and comma thousands both work (`Rp 25.000`, `€1.299,00`).
- **9 Dec 2026** — Phone test of build 1.0.1: Home shows the three senses and the Hot list; Price mode read a dollar price from a photo and picked US dollars by itself.

- **14 Dec 2026** — Phantom connection failure traced with `adb logcat` over three attempts: Phantom gets the request (`MWA session started, callingPackage=com.softalpha.sonar`), starts its local server 5 to 36 seconds later, and Sonar's attempts go from "refused" to "no answer in 200 ms" until the library's 30-second limit runs out. Both limits are constants in `mobile-wallet-adapter-clientlib` 2.1.1, so there is no safe fix in Sonar. Wallet errors (connect, sign-in, swap, alerts) now go through one helper that shows a plain sentence and Try again. The unfinished Pay feature moved to the `pay-wip` branch and is not in this build.

- **14 Dec 2026** — Published [v1.0.1 on GitHub Releases](https://github.com/softalpha0/sonar/releases/tag/v1.0.1) (versionCode 2, arm64, signed with the same key as 1.0.0); the README links to it.
- **14 Dec 2026** — First real mainnet swap from the 1.0.1 release APK: 0.01 SOL → 5.077 WIF through the swap sheet, signed in Solflare over Mobile Wallet Adapter. Checked on chain; signature in `evidence/` and in Verified on-chain evidence.
- **14 Dec 2026** — Research a token from Feel: tapping the token name or the Safety chip opens the full report (back returns to Feel, and Feel pauses meanwhile); the report links to GeckoTerminal and Solscan and copies the address; press and hold a token in any list to open its report. Published [v1.0.2 on GitHub Releases](https://github.com/softalpha0/sonar/releases/tag/v1.0.2) (versionCode 3, same key); installed on the test phone and it starts cleanly. The README links to it.
- **14 Dec 2026** — Token page: one screen per token, opened by tapping a token anywhere. New proxy route `/token/:mint/page` (CoinGecko onchain token data + token info, plus the report) and chart ranges on `/pool/:address/ohlcv`, with tests; fields checked against CoinGecko's API docs and verified on the live proxy for $WIF and TSLAx. Published [v1.0.3 on GitHub Releases](https://github.com/softalpha0/sonar/releases/tag/v1.0.3) (versionCode 4, same key). Phone test passed: chart tabs, stats, socials, your position, full report and back, Feel it, Buy, Watch, the stock panel, long-press and Home.
- **14 Dec 2026** — Four screenshots from the phone added to `docs/` and the top of this README (Feel, Token page, Wake Replay, report with a confirmed swap).
- **14 Dec 2026** — Website, privacy policy and terms on GitHub Pages. v1.0.3 submitted to the Solana dApp Store (in review). [Demo video](https://youtu.be/DCrrVK4pYoA) published.
- **14 Dec 2026** — Second real mainnet swap recorded: 0.01 SOL → 308.34 Punch from the v1.0.3 safety report, signed in Solflare. Checked on chain; in `evidence/` and Verified on-chain evidence.
- **15 Dec 2026** — v1.0.4: the wallet prompt showed github.com instead of Sonar, and the dApp Store rejected v1.0.3 for it. The Mobile Wallet Adapter identity is now Sonar at `https://softalpha0.github.io/sonar` with `icon.png` (added to the GitHub Pages site), and the sign-in domain matches it. Published [v1.0.4 on GitHub Releases](https://github.com/softalpha0/sonar/releases/tag/v1.0.4) (versionCode 5, same key, arm64). Phone test passed: Solflare and the Fake Wallet both show Sonar.

### Overnight session, 8 Dec 2026 (unattended)

**Done and pushed:** monorepo + CI (step 1), mobile scaffold (step 2), shared engine (step 3), proxy (step 4). All four steps worked; nothing was skipped. Every push to GitHub succeeded.

**Tested:** `npm run check` passes locally: ESLint (root + the template's `expo lint`), Prettier, TypeScript strict in all three workspaces, 105 Vitest tests. Not tested: anything on a phone, anything against the live CoinGecko or Jupiter APIs.

**Decisions made without asking:**

1. Default branch renamed from `master` to `main`.
2. `apps/mobile` is an npm workspace, so the app can import `@sonar/shared` directly. Expo SDK 58 supports npm workspaces without extra Metro config. The template keeps its own ESLint/Prettier style (no semicolons, 120 columns); the rest of the repo uses Prettier with semicolons, 100 columns.
3. Removed the template's own `README.md` and `og-image.png` from `apps/mobile` (one README rule). The template's Apache-2.0 `LICENSE` stays in `apps/mobile`.
4. Android package id `com.softalpha.sonar`, app name "Sonar", URL scheme `sonar`, dark UI. Change in `apps/mobile/app.json` if you prefer another id; do it before the first release build.
5. TypeScript 6.0 everywhere (the template needs it; typescript-eslint supports up to 6.0). ESLint 9.
6. CoinGecko's `/coins/{id}/history` now documents `date` as `YYYY-MM-DD` (AGENTS.md says `DD-MM-YYYY`). The proxy accepts either from the app and sends `YYYY-MM-DD` upstream.
7. The token info endpoint already returns the top-10 holder share, so `/token/:mint` and the report use it and only fall back to `top_holders` when it is missing.
8. CoinGecko has a WebSocket `OnchainTrade` channel (Basic plan and up). Feel will poll `/pool/:address/trades` every 3–5 s for now; the WebSocket stays as a later upgrade (needs a Durable Object).
9. Trades are de-duplicated by CoinGecko's trade id (which includes the log index) instead of the tx hash, so two swaps in one transaction are both counted.
10. Jupiter: Swap API v1 at `https://api.jup.ag/swap/v1` (quote → swap). `lite-api.jup.ag` is deprecated. The key is optional: keyless works but is limited to about 0.5 requests per second. Jupiter now recommends v2 (`/order` + `/build`); v1 is kept because it supports `ExactOut` + `destinationTokenAccount`, which the unfinished Pay feature on the `pay-wip` branch needs (Pay is not in this build). The base URL is a variable in `wrangler.toml`.
11. Alerts are tied to a wallet by a signed sign-in message (ed25519, checked in the Worker), not by a session store. Added `GET /alerts` (the app needs to list them) and `PUT /push-token` (where the app sends its Expo push token) to the routes in AGENTS.md.
12. In-memory cache instead of the Cache API (which does not work on `workers.dev`).
13. Dump sensitivity: Medium = the brief's numbers (3% sell, 30% liquidity, 25% price in 5 min). Low = 5% / 40% / 35%. High = 2% / 20% / 15%.
14. Safety report "Watch" levels (the brief only defines Danger): liquidity under $50k, pool under 7 days, top-10 over 30%, sells over 55% of last-hour volume, GeckoTerminal score under 30. Missing data is a Watch with a "we couldn't check" sentence, never a crash.
15. Price parsing also accepts `#` and a bare `N` for naira (common on Nigerian price tags), the word "naira", `k`/`m` for thousands and millions, and decimal commas (`€3,50`). Price mode was widened from naira only to 20 currencies on 9 Dec. CoinGecko does not price SOL in Kenyan shillings or Ghanaian cedis, so those are not offered.

**What you need to do in the morning:**

1. `git pull` and run `npm install` from `C:\dev\sonar`, then `npm run check` to see everything pass on your side.
2. npm 11 blocked two install scripts (`esbuild`, `workerd`). Tests and the Wrangler dry run worked without them. If `npx wrangler dev` complains, run `npm install-scripts approve esbuild workerd` and `npm install` again.
3. Proxy key: create `apps\proxy\.dev.vars` with one line `COINGECKO_API_KEY=your_key`, then `cd apps\proxy` and `npx wrangler dev`. Try `http://localhost:8787/health` and `http://localhost:8787/token/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm`. If a field comes back empty, tell me: the shapes were matched to the docs, not to a live response.
4. Deploy the proxy: `npx wrangler login`, `npx wrangler kv namespace create ALERTS` (paste the id into `apps/proxy/wrangler.toml`), `npx wrangler secret put COINGECKO_API_KEY`, `npx wrangler deploy`. Put the URL at the top of this README and in `apps/mobile/.env` as `EXPO_PUBLIC_PROXY_URL`.
5. Connect your phone (USB debugging on), then `npx -y solana-mobile@latest doctor` and `npx -y solana-mobile@latest device install fakewallet`.
6. `cd apps\mobile` and `npm run android` for the first dev build (slow the first time, and Gradle needs a few GB free). Check that connect + sign message works with the Fake Wallet: that closes Phase 0.
7. Optional: a free Jupiter API key from portal.jup.ag, set with `npx wrangler secret put JUPITER_API_KEY`.

## Credits

- Feel sounds (clicks, ping, thud) are synthesised by our own script, [`apps/mobile/scripts/make-sounds.mjs`](apps/mobile/scripts/make-sounds.mjs): no third-party audio.
- App scaffolded from the Solana Mobile Expo Kit Wallet template (Apache-2.0, see `apps/mobile/LICENSE`).

[Data by CoinGecko API](https://www.coingecko.com/en/api)
