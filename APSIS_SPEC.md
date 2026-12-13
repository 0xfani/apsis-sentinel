# APSIS — Autonomous LP Range & Volatility Sentinel on Solana

## 1. Project Overview
Apsis is an autonomous liquidity-range copilot and volatility sentinel for Solana concentrated liquidity providers (Meteora DLMM & Orca Whirlpools). Inspired by orbital mechanics (*periapsis* = lower price bound, *apoapsis* = upper price bound), Apsis fetches real-time pool liquidity and 168-hour historical OHLCV data from **CoinGecko Analyst API**, calculates empirical price-range boundaries, monitors range drift autonomously, and generates **Solana Actions (Blinks)** for 1-click defensive swaps via Jupiter.

## 2. Hackathon Non-Negotiable Rules (Superteam x CoinGecko Long Tail Track)
1. **Zero Fabricated Data:** Every price, volatility percentage, ATR, liquidity reserve, and range bound MUST come directly from live CoinGecko API responses and deterministic TypeScript math. Never hardcode mock market numbers.
2. **Mandatory CoinGecko Attribution:** Display visible attribution (`Powered by CoinGecko API`) with clickable endpoint/source trace badges on every data card and audit log entry.
3. **Security & Key Hygiene:** Never commit `.env` or API keys. Always maintain `.env.example` with placeholder values only.
4. **Meaningful Solana Integration:**
   - Read live Solana pool/wallet states via `@solana/web3.js`.
   - Expose valid Solana Actions (`GET` & `POST`) at `/api/actions/guard` + `/public/actions.json` that build real unsigned Jupiter swap transactions for defensive rebalancing.
   - Support a `Mainnet / Devnet` mode toggle in the UI.

## 3. Tech Stack
- **Framework:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Data Layer:** CoinGecko Analyst API (`https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`)
- **Solana Layer:** `@solana/web3.js`, `@solana/actions`, Jupiter Quote & Swap API (`https://quote-api.jup.ag/v6`)
- **Charts & Icons:** `lucide-react`, lightweight custom SVG or `recharts` with tabular monospace typography (`JetBrains Mono` / `Geist Mono`)

## 4. Visual & UI Design System (Grid Minimalist Financial Terminal)
- **Aesthetic:** Ultra-clean light off-white financial workbench (NO dark neon AI slop, NO heavy gradients, NO floating chat widgets).
- **Palette:**
  - Canvas background: `#FAFAFA`
  - Card surface: `#FFFFFF` with `1px solid #E4E4E7` hairline border and `rounded-xl`
  - Primary ink & logo mark: `#09090B`
  - Muted secondary text: `#71717A`
  - Semantic status badges only:
    - `IN_ORBIT`: `#16A34A` (Emerald text on `#F0FDF4` pill)
    - `DRIFT_WARNING`: `#D97706` (Amber text on `#FFFBEB` pill)
    - `OUT_OF_RANGE`: `#DC2626` (Red text on `#FEF2F2` pill)
- **Layout Structure (3-Zone Grid):**
  1. **Left Sidebar (220px):** Custom monochrome SVG logo (tilted elliptical orbit with two solid apsis dots + "Apsis" wordmark), navigation (`Overview`, `Monitored Pools`, `Blinks Guard`, `Audit Logs`), and bottom `Mainnet / Devnet` toggle.
  2. **Top Row (2 Asymmetric Cards):**
     - **Left Card (60% width):** Historical 7-day price line chart from CoinGecko OHLCV with horizontal dashed lines marking `Apoapsis (Max Price)` and `Periapsis (Min Price)`, plus confidence selector (`Conservative 95%`, `Balanced 68%`, `Aggressive 50%`).
     - **Right Card (40% width):** Monitored Solana Pools list (pre-loaded with the verified default pools in Section 7 so first load works immediately) with top-right buttons: `Analyze Pool` and `Trigger Blink`.
  3. **Bottom Row (Full-Width Card):** **Autonomous Sentinel Audit Log** — chronological telemetry feed showing timestamp, pool name, CoinGecko endpoints queried, volatility status pill, and direct 1-click `Execute Guard Blink` action.

## 5. Folder Architecture
```text
apsis/
├── APSIS_SPEC.md
├── .env.example
├── public/
│   └── actions.json
└── src/
    ├── app/
    │   ├── layout.tsx
    │   ├── page.tsx
    │   └── api/
    │       ├── pools/analyze/route.ts
    │       ├── agent/tick/route.ts
    │       └── actions/guard/route.ts
    ├── lib/
    │   ├── coingecko.ts
    │   ├── volatility.ts
    │   └── solana.ts
    └── components/
        ├── Sidebar.tsx
        ├── OrbitalRangeChart.tsx
        ├── MonitoredPoolsCard.tsx
        └── SentinelAuditLog.tsx
```

## 6. Core API Contracts
- `GET /api/pools/analyze?pool=<solana_pool_address>&horizon=24`: Calls `fetchSolanaPoolData()` and `calculateOrbitalRange()`, returning pool metadata, 168 hourly candles, computed ranges, and CoinGecko attribution metadata.
- `POST /api/agent/tick`: Runs an autonomous evaluation cycle across monitored pools, appends a grounded decision record (with exact CoinGecko endpoint citations), and flags if `DRIFT_WARNING` or `OUT_OF_RANGE` triggers a Blink recommendation.
- `GET & POST /api/actions/guard`: Implements Solana Actions spec. `GET` returns Blink card metadata (`title`, `icon`, `description`, `label`, `links.actions`). `POST` accepts `{ account }` and returns a serialized base64 Jupiter swap transaction (`SOL -> USDC` defensive hedge) ready for wallet signature.

## 7. Pre-Loaded Verified Solana Pools (Default Seed List)
Pre-populate `MonitoredPoolsCard` and `/api/agent/tick` with these verified mainnet Solana concentrated-liquidity pools:
1. **Meteora DLMM SOL-USDC (Bin Step 10, 0.10%):** `BGm1tav58oGcsQJehL9WXBFXF7D27vZsKefj4xJKD5Y`
2. **Meteora DLMM SOL-USDC (Bin Step 10, 0.03%):** `G2YJfYeBT3YXiwfMF8oyFhqYjGVDj4WLr3NKcCzpyELS`
3. **Orca Whirlpool SOL-USDC (Concentrated Liquidity):** `HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ`