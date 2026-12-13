import type { CoinGeckoAttribution, OhlcvCandle, PoolData } from "./coingecko";
import type { VolatilityAnalysis } from "./volatility";

/** Shape returned by `GET /api/pools/analyze`. */
export interface AnalyzeResponse {
  pool: PoolData;
  candles: OhlcvCandle[];
  analysis: VolatilityAnalysis;
  attribution: CoinGeckoAttribution;
}

export interface TickEntry {
  pool: PoolData;
  analysis: VolatilityAnalysis;
  attribution: CoinGeckoAttribution;
  recommendBlink: boolean;
  policy?: import("./policy").PolicyEvaluation;
}

export interface TickFailure {
  pool: string;
  error: string;
}

/** Shape returned by `POST /api/agent/tick`. */
export interface TickResponse {
  evaluatedAt: string;
  results: (TickEntry | TickFailure)[];
}

export function isTickEntry(result: TickEntry | TickFailure): result is TickEntry {
  return "analysis" in result;
}

/** Blink card metadata returned by `GET /api/actions/guard`. */
export interface BlinkMetadataResponse {
  title: string;
  icon: string;
  description: string;
  label: string;
  links: {
    actions: { label: string; href: string; parameters?: unknown[] }[];
  };
}

export interface MonitoredPoolSeed {
  address: string;
  /** Static dex/product label from the spec seed list — never a market number. */
  venue: string;
}
