# Sonar

Your phone pings back what the market is doing.

[![CI](https://github.com/softalpha0/sonar/actions/workflows/ci.yml/badge.svg)](https://github.com/softalpha0/sonar/actions/workflows/ci.yml)

- **Demo video:** _coming soon_
- **APK download:** _coming soon (GitHub Release)_
- **Proxy URL:** _not deployed yet_

## Contents

1. [Problem](#problem)
2. [What it does](#what-it-does)
3. [Try it](#try-it)
4. [How it works](#how-it-works)
5. [How CoinGecko API is used](#how-coingecko-api-is-used)
6. [How Solana Mobile is used](#how-solana-mobile-is-used)
7. [Guarantees](#guarantees)
8. [Verified on-chain evidence](#verified-on-chain-evidence)
9. [Tech stack](#tech-stack)
10. [Run it yourself](#run-it-yourself)
11. [Testing](#testing)
12. [Project layout](#project-layout)
13. [Known limitations](#known-limitations)
14. [Build log](#build-log)
15. [Credits](#credits)

## Problem

People who trade small, fast-moving Solana tokens can't watch a chart all day. By the time they look, the pump is over or the pool has been drained.

## What it does

Sonar turns live market data into things your phone can do: buzz, click, ring, and see.

_This section only lists features that work. It fills in as each one lands._

## Try it

_Steps land here once the APK is released._

## How it works

_Architecture, flow and state diagrams land here._

## How CoinGecko API is used

_Endpoint table lands here as each proxy route is wired._

## How Solana Mobile is used

_Mobile Wallet Adapter connect, sign-in and sign-and-send land here._

## Guarantees

| Guarantee                     | How                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------- |
| No API key in the APK or repo | The app only talks to our proxy; the key is a Worker secret                      |
| No custody                    | Sonar never holds keys or funds; every transaction is signed in your wallet      |
| You sign every transaction    | Swaps go through Mobile Wallet Adapter                                           |
| Replay is labelled            | The recorded dump replay is always shown as "Replay" and uses recorded real data |

## Verified on-chain evidence

_Mainnet swap signatures land here (see `evidence/`)._

## Tech stack

- Android app: Expo / React Native, Mobile Wallet Adapter
- Proxy: Cloudflare Worker with Hono
- Engine: pure TypeScript in `packages/shared`
- Tooling: TypeScript (strict), ESLint, Prettier, Vitest, GitHub Actions

## Run it yourself

_Fresh-folder steps for Windows and macOS/Linux land here._

## Testing

```bash
npm install
npm run check   # lint + typecheck + tests
```

## Project layout

```
sonar/
├─ apps/
│  ├─ mobile/      # Expo app (Expo Kit Wallet template)
│  └─ proxy/       # Cloudflare Worker (Hono): CoinGecko + Jupiter proxy
├─ packages/
│  └─ shared/      # Engine: heat, dump detection, ₦ parsing, safety report
├─ docs/           # Screenshots and diagrams for this README
├─ evidence/       # Mainnet tx signatures and screenshots
└─ .github/workflows/ci.yml
```

## Known limitations

_Listed honestly as they come up._

## Build log

- **8 Dec 2026** — Monorepo set up: npm workspaces, TypeScript strict, ESLint, Prettier, Vitest, CI.
- **8 Dec 2026** — Mobile app scaffolded with `npx solana-mobile@latest create mobile --template expo-kit-wallet` (Expo SDK 58, React Native 0.88, @solana/kit, MWA). Renamed to Sonar (`com.softalpha.sonar`, dark theme). Not built yet: needs a device.

## Credits

[Data by CoinGecko API](https://www.coingecko.com/en/api)
