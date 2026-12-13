# Apsis — Autonomous LP Range & Volatility Sentinel on Solana

**Apsis** is a liquidity-range copilot for Solana concentrated-liquidity providers. It pulls live
pool state and 168 hours of hourly OHLCV from the **CoinGecko Analyst API**, derives statistically
grounded range bounds, monitors those bounds autonomously, and turns any drift decision into a
**Solana Action (Blink)** that builds a real, unsigned Jupiter swap for defensive rebalancing.

> Built for the **Superteam × CoinGecko "Long Tail" track**: every number on screen is fetched live,
> every card carries CoinGecko attribution, and the Solana integration executes real instructions.

![Apsis dashboard — overview](docs/screenshots/overview.png)

---

## Why "orbital mechanics"?

A concentrated LP position is an orbit around a price. The position is healthy while price stays
inside its path; the moment price escapes, liquidity becomes single-sided and stops earning fees.

| Orbital term  | LP meaning                                                    |
| ------------- | ------------------------------------------------------------- |
| **Periapsis** | Lower bound of the LP price range (closest approach to the floor) |
| **Apoapsis**  | Upper bound of the LP price range (farthest reach of the ceiling) |
| **In orbit**  | Spot price is inside the active range — position is earning      |
| **Drift**     | Spot is approaching an edge — the range is decaying             |
| **Escape**    | Spot has left the range — 100% single-sided, fees stop          |

Apsis computes the orbit from realised volatility instead of guessing: hourly log returns →
σ → z-score-scaled projected volatility over the configured horizon → symmetric bounds around spot.
The three selectable profiles map to the classic confidence intervals:

| Profile      | z-score | Coverage |
| ------------ | ------- | -------- |
| Conservative | 1.95996 | 95%      |
| Balanced     | 0.99446 | 68%      |
| Aggressive   | 0.67449 | 50%      |

---

## What the dashboard does

- **Orbital Range Chart (60%)** — 7-day hourly close line, dashed `Apoapsis (Max Price)` /
  `Periapsis (Min Price)` bands from the selected risk profile, hover crosshair with exact candle
  price + UTC timestamp, live metric strip (spot, 24h ATR, hourly σ, projected volatility,
  historical in-band %, pool reserve).
- **Active range simulator** — type `Your Min Price` / `Your Max Price` to test a hypothetical LP
  range. The drift verdict (`IN_ORBIT`, `DRIFT_WARNING`, `OUT_OF_RANGE`) and the distance-to-edge
  figures are recomputed on every keystroke against the live spot price.
- **Monitored Pools (40%)** — pre-loaded with the three verified mainnet pools, per-row live price
  and status, a custom Solana pool address input, `Analyze Pool` and `Trigger Blink` actions.
- **Sentinel Audit Log** — one click runs an autonomous cycle across every monitored pool and
  appends a telemetry row: timestamp, pool, semantic status pill, data-grounded rationale, the exact
  CoinGecko endpoints queried (click to copy the full URL) and a 1-click `Execute Guard Blink`.
- **Blinks Guard** — documents and exercises the Solana Action: `GET` returns the Blink card,
  `POST { account }` returns a base64 `VersionedTransaction`, and `/actions.json` publishes the rule
  so any Blink-aware client can resolve it.
- **Mainnet / Devnet switch** — changes the RPC target shown in the sidebar and the network context
  passed to the guard (Jupiter liquidity is mainnet-only; on devnet the guard surfaces a routing
  error instead of inventing a transaction).

Zero mock market numbers: with no analysis loaded the UI renders `—`, skeletons or an explicit error
state. Nothing is hardcoded except the three seed pool addresses, which are identifiers.

---

## Tech stack

| Layer      | Choice                                                             |
| ---------- | ------------------------------------------------------------------ |
| Framework  | Next.js 16.5 (App Router, React 19, Turbopack, Cache Components)   |
| Styling    | Tailwind CSS v4, custom theme tokens, JetBrains Mono for numerals  |
| Charts     | Hand-built interactive SVG (no chart dependency)                   |
| Market data| CoinGecko Analyst API (`pro-api.coingecko.com`)                    |
| On-chain   | `@solana/web3.js`, `@solana/actions`, Jupiter Swap API (`lite-api.jup.ag/swap/v1`) |

---

## Local setup

### 1. Prerequisites

- Node.js **20.9+** (22 LTS recommended) and npm
- A **CoinGecko Analyst** (or above) API key — the Onchain endpoints used here are not on the free tier
- A Solana RPC endpoint (the public one works for reads; a dedicated provider is recommended)

### 2. Install

```bash
git clone <your-fork-url> apsis
cd apsis
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

`.env.example` documents the core variables; optional wallet delegate, Telegram and schedule variables are
listed there as placeholders only:

```dotenv
# CoinGecko Analyst API key (server-side only, never exposed to the browser)
COINGECKO_API_KEY=your_coingecko_analyst_api_key

# Solana RPC used for on-chain reads inside the Blink handler
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com

# Optional overrides
SOLANA_DEVNET_RPC_URL=https://api.devnet.solana.com
JUPITER_SWAP_API_URL=https://lite-api.jup.ag/swap/v1

# Public origin used to build absolute Blink URLs (/api/actions/guard, /actions.json)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Security:** `.env` is git-ignored and must never be committed, pasted into a screenshot, or
> shipped to the client. `COINGECKO_API_KEY`, Telegram credentials and any future delegate secret are
> server-only. `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_APSIS_DELEGATE_PUBKEY` are public values.

### 4. Run

```bash
npm run dev        # http://localhost:3000
npm run typecheck  # next typegen + tsc --noEmit
npm run build      # production build (must pass with zero TS/Next errors)
npm run start      # serve the production build
```

The dashboard auto-analyzes the first seed pool on load, then runs one autonomous agent tick
(≈1.2 s later) so the audit log is populated immediately. Further cycles are on demand.

---

## How CoinGecko API is Used

All requests go through `src/lib/coingecko.ts`, which attaches `x-cg-pro-api-key` server-side and
returns an `attribution` envelope (`provider`, `endpointsUsed`, `fetchedAt`) that the UI renders on
every card.

| Endpoint | Called from | Purpose |
| -------- | ----------- | ------- |
| `GET /onchain/networks/solana/pools/{pool_address}` | `fetchSolanaPoolData()` | Live pool state: name, dex, base token USD price, reserve in USD, token relationships (base/quote mint) |
| `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/hour?limit=168&currency=usd` | `fetchSolanaPoolData()` | 168 hourly candles (OHLCV, USD-denominated so every candle is comparable to the pool's USD price) used for volatility, ATR, empirical range bounds and the 7-day chart |
| `GET /onchain/networks/solana/pools/megafilter?sort=reserve_in_usd_desc` | `discoverHighYieldSolanaPools()` | Pool discovery by reserve for the long-tail workflow (server helper; not required for the dashboard boot) |

Base URL: `https://pro-api.coingecko.com/api/v3`.

### Derivations (`src/lib/volatility.ts`)

1. **Hourly σ** — standard deviation of log returns `ln(pₜ / pₜ₋₁)` across up to 168 candles.
2. **Projected volatility** — `σ · √horizon` (default horizon = 24 h, overridable via `?horizon=`).
3. **Range bounds** — `spot · e^(±z · projectedVolatility)` per profile; confidence labels come from
   the same z-scores (95 / 68 / 50).
4. **24h ATR** — mean of true range over the last 24 candles.
5. **Historical in-band %** — share of closes inside the balanced band (empirical sanity check).
6. **Status** — distance of spot from the 24h mid-range normalised by the 24h range:
   `> 1 → OUT_OF_RANGE`, `> 0.75 → DRIFT_WARNING`, else `IN_ORBIT`.

Every rationale string is generated from those computed values, so the audit log cites numbers that
exist in the same response — no prose is templated with invented figures.

**Attribution:** the `Powered by CoinGecko API` badge appears in the chart header, the watchlist
header, the audit log header and the app header; each audit row exposes the exact endpoint paths as
clickable pills. Attribution is a requirement of the track and stays visible in the UI.

---

## How Solana is Used

### 1. Pool & wallet state

- Pool identity, dex and reserve come from CoinGecko Onchain (network `solana`).
- `getConnection()` in `src/lib/solana.ts` opens a `@solana/web3.js` `Connection` to
  `SOLANA_RPC_URL` and reads the live **lamport balance** of the signing wallet before any swap is
  built — the hedge size is derived from on-chain state, not from a constant.

### 2. Jupiter swap routing

> Jupiter's legacy `quote-api.jup.ag/v6` host is decommissioned. Apsis targets the successor
> `lite-api.jup.ag/swap/v1`, which keeps the same quote → swap contract and needs no key. Override
> with `JUPITER_SWAP_API_URL` if you run a paid/keyed endpoint.

`buildDefensiveSwap(account, network)`:

1. Validates the wallet `PublicKey` and reads the live lamport balance via RPC (devnet routing is
   rejected up front — liquidity is mainnet-only).
2. Sizes the hedge at `min(5% of balance, 0.1 SOL)` and refuses amounts ≤ 5 000 lamports.
3. Requests a quote: `SOL → USDC` (`So111…112` → `EPjF…Dt1v`), 100 bps slippage.
4. Posts the quote to `/swap` with `wrapAndUnwrapSol` + `dynamicComputeUnitLimit`.
5. Returns the deserialised `VersionedTransaction`; the route re-serialises it to base64 for the
   client. Apsis never signs and never sees a private key.

### 3. Solana Actions / Blinks

- `GET /api/actions/guard` → Blink card metadata (`title`, `icon`, `description`, `label`,
  `links.actions`) with permissive CORS so Blink-aware clients and dial cards can read it.
- `POST /api/actions/guard` with `{ "account": "<pubkey>", "network": "mainnet" | "devnet" }` (the
  network field is optional, defaults to mainnet) → `{ transaction, message }` (base64 unsigned
  transaction).
- `public/actions.json` publishes the rule so `solana-action:` URLs resolve to this deployment.
- The in-app **Blink preview drawer** calls both endpoints live, shows the returned transaction
  length, and lets you copy the base64 payload to inspect or sign it yourself.

Try it with the [Blink inspector](https://www.blinks.xyz/inspector) by pasting:
`solana-action:https://<your-deployment>/api/actions/guard`.

### 4. Mainnet / Devnet

The sidebar toggle switches the displayed RPC and the network context used by the guard. Reads work
on either cluster; Jupiter's routing liquidity is mainnet-only, so devnet runs surface an explicit
routing error rather than a fabricated transaction.

### Native wallet signing

The top-bar wallet control connects to Phantom or Solflare through their injected browser providers.
The app reads the connected public key and live SOL balance; it never asks for a seed phrase. In the
Blink drawer, **Sign & Execute Guard** requests an unsigned Jupiter `VersionedTransaction`, asks the
wallet to sign and submit it, then links to Solana Explorer. A successful click sends a real swap and
requires the user to review/approve it in the wallet.

The optional delegate panel builds SPL Token `Approve`/`Revoke` instructions for USDC or wrapped SOL.
It verifies the token account's owner and mint, and the wallet signs the instruction. The allowance is
limited to the entered amount and can be revoked. `APSIS_DELEGATE_PRIVATE_KEY` is a reserved placeholder
only: this version never reads it or signs transactions server-side.

### Auto-delegate policy safety boundary

Policy settings (active toggle, cap, cooldown and strict pool-mint whitelist) are stored in this browser
and included in manual/live-poll tick requests. `Auto-Delegate Active` is **simulation-only**: policy
checks are recorded in telemetry, but no transaction is created or sent by the agent, on mainnet or
devnet. Mainnet results explicitly require manual wallet signing. Browser-local cooldown state is not a
reliable cross-device/serverless lock; scheduled Vercel ticks use safe defaults with auto-delegate disabled.

### Browser and Telegram alerts

Enable Browser Alerts to request Notification permission; drift/out-of-range results can show a native
notification, play a short Web Audio chime, and flash the tab title until acknowledged. Optional live
polling runs every 30 or 60 seconds while the page is open; use Manual to disable it.

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` on the server to send MarkdownV2 pool alerts with live
CoinGecko price, balanced bounds, volatility rationale and a mobile Dial Blink link. **Test Telegram
Alert** reports a setup message when those values are missing. The Vercel Schedule in `vercel.json`
targets `GET /api/agent/tick` every 15 minutes. This matches Hobby's minimum schedule interval; execution
may be delayed by up to 15 minutes. Set a random `CRON_SECRET` of at least 16 characters in the Vercel
environment so scheduled requests authenticate. Scheduled ticks use live CoinGecko data and do not
submit swaps. See [Vercel Schedules](https://vercel.com/docs/schedules).

---

## API routes

| Route | Method | Contract |
| ----- | ------ | -------- |
| `/api/pools/analyze?pool=<address>&horizon=24` | `GET` | `fetchSolanaPoolData()` + `calculateOrbitalRange()` → `{ pool, candles, analysis, attribution }` |
| `/api/agent/tick` | `GET` / `POST` | Evaluates the three seeded pools with `Promise.allSettled`; GET is schedule-authenticated and POST is the browser/manual policy-aware tick |
| `/api/actions/guard` | `GET` / `POST` / `OPTIONS` | Solana Actions contract described above |
| `/api/actions/delegate` | `POST` | Builds a bounded SPL Token approve/revoke transaction for the connected wallet to sign |
| `/api/alerts/test` | `POST` | Sends a test Telegram message when configured; otherwise returns setup instructions |

The Vercel Schedule runs `GET /api/agent/tick` every 15 minutes; require `CRON_SECRET` in the deployment.
Browser tick requests remain `POST` and include the local policy settings for simulation only.

Errors are returned as `{ "error": "<message>" }` with `400` (bad input) or `502` (upstream
CoinGecko failure) and are surfaced in the UI as actionable error cards with a retry button.

---

## Design system

Minimalist light financial terminal — no neon, no gradients, no chat widgets.

| Token | Value | Usage |
| ----- | ----- | ----- |
| Canvas | `#FAFAFA` | App background |
| Surface | `#FFFFFF` + `1px solid #E4E4E7`, `rounded-xl` | Cards |
| Ink | `#09090B` | Primary text, logo mark, primary buttons |
| Muted | `#71717A` | Secondary text, table labels |
| `IN_ORBIT` | `#16A34A` on `#F0FDF4` | Status pill |
| `DRIFT_WARNING` | `#D97706` on `#FFFBEB` | Status pill |
| `OUT_OF_RANGE` | `#DC2626` on `#FEF2F2` | Status pill |

All prices, percentages, ATR values and timestamps render in **JetBrains Mono** with
`font-variant-numeric: tabular-nums` (`.tnum` utility) so numbers stay column-aligned while live data
updates.

---

## Repository layout

```text
apsis/
├── APSIS_SPEC.md
├── README.md
├── .env.example
├── docs/screenshots/          # drop dashboard captures here
├── public/actions.json        # Blink rule registry
├── public/apsis.svg           # Blink card icon
└── src/
    ├── app/
    │   ├── layout.tsx         # fonts, metadata
    │   ├── page.tsx           # dashboard shell + state orchestration
    │   ├── globals.css        # theme tokens, tabular-numeral utility
    │   └── api/
    │       ├── pools/analyze/route.ts
    │       ├── agent/tick/route.ts
    │       └── actions/guard/route.ts
    ├── components/
    │   ├── Sidebar.tsx
    │   ├── OrbitalRangeChart.tsx
    │   ├── MonitoredPoolsCard.tsx
    │   ├── SentinelAuditLog.tsx
    │   ├── BlinkDrawer.tsx
    │   └── ui.tsx             # cards, pills, citation pills, icons
    └── lib/
        ├── coingecko.ts       # Analyst API client + attribution
        ├── volatility.ts      # deterministic range math
        ├── solana.ts          # RPC read + Jupiter v6 swap building
        ├── format.ts          # price/time formatters
        └── types.ts           # shared API response types
```

---

## Screenshots

Captured from the live app (mainnet, 1512px) — see [`docs/screenshots/`](docs/screenshots/):

| File | View |
| ---- | ---- |
| `overview.png` | Full dashboard, audit log populated |
| `range-chart.png` | Orbital chart with simulated range + `OUT_OF_RANGE` verdict |
| `blink-preview.png` | Blink drawer with a built Jupiter transaction |
| `audit-log.png` | Agent tick telemetry rows |

---

## Limitations & next steps

- Browser ticks can be manual or 30/60-second polling; the Vercel Schedule runs a server-side tick every 15 minutes when configured.
- The volatility model is a log-normal random-walk approximation — no jump risk, no funding, no
  order-book depth. Treat bounds as a sizing heuristic, not a guarantee.
- Hedge routing is SOL → USDC only; per-pool token pairs and position NFTs are on the roadmap.
- CoinGecko rate limits apply: each dashboard analysis costs two Onchain calls, each tick costs six.

---

## Data attribution & disclaimer

Market and on-chain pool data provided by the **CoinGecko Analyst API** — see
[coingecko.com/en/api](https://www.coingecko.com/en/api). Pool state, OHLCV, prices and reserves are
reproduced from that API without modification; computed ranges, ATR, σ and status values are
deterministic TypeScript derivations of the returned candles.

Routing and execution are provided by **Jupiter v6** and the **Solana** network. Apsis is a
non-custodial monitoring tool: transactions are built unsigned and signed only in the user's wallet.
Nothing here is financial advice.
