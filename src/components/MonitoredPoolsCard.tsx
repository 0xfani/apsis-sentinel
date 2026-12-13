"use client";

import { useState } from "react";
import type { AnalyzeResponse, MonitoredPoolSeed } from "@/lib/types";
import type { OrbitStatus } from "@/lib/volatility";
import { fmtPrice, shortAddress } from "@/lib/format";
import { Button, Card, CardHeader, ErrorState, Icon, Spinner, StatusPill } from "./ui";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Last-known snapshot from the autonomous agent tick, used until a full analysis lands. */
export interface PoolFallback {
  name: string;
  price: number;
  status: OrbitStatus;
}

export default function MonitoredPoolsCard({
  pools,
  selected,
  analyses,
  fallbacks = {},
  loading,
  errors,
  onSelect,
  onAnalyze,
  onAdd,
  onOpenBlink,
}: {
  pools: MonitoredPoolSeed[];
  selected: string;
  analyses: Record<string, AnalyzeResponse>;
  fallbacks?: Record<string, PoolFallback>;
  loading: Record<string, boolean>;
  errors: Record<string, string>;
  onSelect: (address: string) => void;
  onAnalyze: () => void;
  onAdd: (address: string) => void;
  onOpenBlink: () => void;
}) {
  const [custom, setCustom] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);

  const selectedLoading = Boolean(loading[selected]);
  const knownPools = new Set([...Object.keys(analyses), ...Object.keys(fallbacks)]).size;
  const statuses = pools
    .map((pool) => analyses[pool.address]?.analysis.status ?? fallbacks[pool.address]?.status)
    .filter((status): status is OrbitStatus => Boolean(status));

  function submitCustom() {
    const address = custom.trim();
    if (!BASE58.test(address)) {
      setInvalid("Enter a valid base58 Solana pool address (32–44 chars).");
      return;
    }
    setInvalid(null);
    onAdd(address);
    setCustom("");
  }

  return (
    <Card className="flex flex-col">
      <CardHeader
        eyebrow="Watchlist"
        title="Monitored pools"
        subtitle={
          <span className="tnum">
            {pools.length} Solana pools · {knownPools} analyzed this session
          </span>
        }
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={onAnalyze}
              disabled={selectedLoading}
              title="Re-run CoinGecko analysis for the selected pool"
            >
              {selectedLoading ? <Spinner /> : <Icon name="refresh" className="h-3 w-3" />}
              Analyze Pool
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={onOpenBlink}
              title="Preview the Solana Action (Blink) used for defensive rebalancing"
            >
              <Icon name="bolt" className="h-3 w-3" />
              Trigger Blink
            </Button>
          </>
        }
      />

      <ul className="divide-y divide-hairline">
        {pools.map((pool) => {
          const analysis = analyses[pool.address];
          const fallback = fallbacks[pool.address];
          const isSelected = pool.address === selected;
          const rowError = errors[pool.address];
          const status = analysis?.analysis.status ?? fallback?.status ?? null;
          const poolName = analysis?.pool.name ?? fallback?.name ?? pool.venue;
          const priceUsd = analysis?.pool.priceUsd ?? fallback?.price ?? null;
          return (
            <li key={pool.address}>
              <button
                type="button"
                onClick={() => onSelect(pool.address)}
                aria-pressed={isSelected}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                  isSelected ? "bg-canvas" : "hover:bg-canvas/60"
                }`}
              >
                <span
                  className={`h-6 w-[2px] shrink-0 rounded-full ${
                    isSelected ? "bg-ink" : "bg-transparent"
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[12.5px] font-medium text-ink">{poolName}</span>
                    {loading[pool.address] ? <Spinner className="h-3 w-3 text-muted" /> : null}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-[10px] text-muted">
                    <span className="tnum">{shortAddress(pool.address, 6, 6)}</span>
                    <span className="text-[#D4D4D8]">·</span>
                    <span className="uppercase tracking-[0.06em]">
                      {analysis?.pool.dex ?? pool.venue}
                    </span>
                    <span className="text-[#D4D4D8]">·</span>
                    <span
                      className="tnum"
                      title="Pool base-token USD price exactly as reported by CoinGecko"
                    >
                      {priceUsd !== null ? `$${fmtPrice(priceUsd)}` : "not analyzed"}
                    </span>
                  </span>
                  {rowError ? (
                    <span className="mt-1 block truncate text-[10px] text-out">{rowError}</span>
                  ) : null}
                </span>
                <span className="shrink-0">
                  {status ? (
                    <StatusPill status={status} />
                  ) : (
                    <span className="text-[10px] uppercase tracking-[0.08em] text-[#A1A1AA]">
                      idle
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="grid grid-cols-3 gap-px border-t border-hairline bg-hairline">
        {[
          { label: "In orbit", count: statuses.filter((s) => s === "IN_ORBIT").length, dot: "bg-orbit" },
          {
            label: "Drift",
            count: statuses.filter((s) => s === "DRIFT_WARNING").length,
            dot: "bg-drift",
          },
          {
            label: "Escaped",
            count: statuses.filter((s) => s === "OUT_OF_RANGE").length,
            dot: "bg-out",
          },
        ].map((item) => (
          <div key={item.label} className="bg-surface px-4 py-2.5">
            <p className="text-[9px] uppercase tracking-[0.12em] text-muted">{item.label}</p>
            <p className="tnum mt-0.5 flex items-center gap-1.5 text-[12px] font-medium text-ink">
              <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
              {item.count}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-auto space-y-2 border-t border-hairline px-4 py-3">
        <label className="block">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-muted">
            Custom Solana pool address
          </span>
          <div className="mt-1 flex gap-2">
            <input
              type="text"
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitCustom();
              }}
              placeholder="e.g. BGm1tav58oGcsQJehL9WXBFXF7D27vZsKefj4xJKD5Y"
              spellCheck={false}
              autoComplete="off"
              className="tnum min-w-0 flex-1 rounded-md border border-hairline bg-surface px-2 py-1.5 text-[11px] text-ink outline-none transition-colors placeholder:text-[#A1A1AA] focus:border-ink"
            />
            <Button size="sm" variant="secondary" onClick={submitCustom} title="Add and analyze">
              <Icon name="plus" className="h-3 w-3" />
              Add
            </Button>
          </div>
        </label>
        {invalid ? <ErrorState message={invalid} compact /> : null}
        <p className="text-[10px] leading-relaxed text-muted">
          Guard Blink builds an unsigned SOL → USDC hedge through the Jupiter swap API. You review
          and sign it in your wallet — Apsis never holds keys.
        </p>
      </div>
    </Card>
  );
}
