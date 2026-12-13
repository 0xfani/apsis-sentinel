"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Sidebar, { type NetworkMode, type TabKey } from "@/components/Sidebar";
import OrbitalRangeChart from "@/components/OrbitalRangeChart";
import MonitoredPoolsCard, { type PoolFallback } from "@/components/MonitoredPoolsCard";
import SentinelAuditLog from "@/components/SentinelAuditLog";
import BlinkDrawer from "@/components/BlinkDrawer";
import WalletControl from "@/components/WalletControl";
import {
  AttributionBadge,
  Button,
  Card,
  CardHeader,
  Icon,
  StatusPill,
} from "@/components/ui";
import { fmtClock, shortAddress } from "@/lib/format";
import { isTickEntry, type AnalyzeResponse, type MonitoredPoolSeed, type TickResponse } from "@/lib/types";
import { DEFAULT_AUTO_DELEGATE_POLICY, normalizeAutoDelegatePolicy, type AutoDelegatePolicy } from "@/lib/policy";
import AutoDelegatePolicyPanel from "@/components/AutoDelegatePolicyPanel";
import TelegramTestButton from "@/components/TelegramTestButton";

/** Verified mainnet seed pools from the spec — addresses only, never market numbers. */
const SEED_POOLS: MonitoredPoolSeed[] = [
  { address: "BGm1tav58oGcsQJehL9WXBFXF7D27vZsKefj4xJKD5Y", venue: "Meteora DLMM" },
  { address: "G2YJfYeBT3YXiwfMF8oyFhqYjGVDj4WLr3NKcCzpyELS", venue: "Meteora DLMM" },
  { address: "HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ", venue: "Orca Whirlpool" },
];

const TAB_COPY: Record<TabKey, { title: string; subtitle: string }> = {
  overview: {
    title: "Overview",
    subtitle: "Orbital range boundaries, watchlist health and autonomous guard telemetry.",
  },
  pools: {
    title: "Monitored Pools",
    subtitle: "Live CoinGecko pool state, 168-hour OHLCV and drift status per pool.",
  },
  blinks: {
    title: "Blinks Guard",
    subtitle: "Solana Actions that turn a drift decision into a signed defensive hedge.",
  },
  logs: {
    title: "Audit Logs",
    subtitle: "Every autonomous tick, its grounded rationale and the endpoints it cited.",
  },
};

export default function Home() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [mode, setMode] = useState<NetworkMode>("mainnet");
  const [pools, setPools] = useState<MonitoredPoolSeed[]>(SEED_POOLS);
  const [selected, setSelected] = useState<string>(SEED_POOLS[0]!.address);
  const [analyses, setAnalyses] = useState<Record<string, AnalyzeResponse>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tick, setTick] = useState<TickResponse | null>(null);
  const [tickRunning, setTickRunning] = useState(false);
  const [tickError, setTickError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [blinkOpen, setBlinkOpen] = useState(false);
  const [policy, setPolicy] = useState<AutoDelegatePolicy>(DEFAULT_AUTO_DELEGATE_POLICY);
  const [policyLoaded, setPolicyLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("apsis.autoDelegatePolicy");
      if (stored) setPolicy(normalizeAutoDelegatePolicy(JSON.parse(stored)));
    } catch { /* Keep the safe default when stored settings are invalid. */ }
    setPolicyLoaded(true);
  }, []);

  useEffect(() => {
    if (policyLoaded) localStorage.setItem("apsis.autoDelegatePolicy", JSON.stringify(policy));
  }, [policy, policyLoaded]);

  const analyze = useCallback(async (address: string) => {
    setLoading((current) => ({ ...current, [address]: true }));
    setErrors((current) => {
      const next = { ...current };
      delete next[address];
      return next;
    });
    try {
      const response = await fetch(
        `/api/pools/analyze?pool=${encodeURIComponent(address)}&horizon=24`,
        { cache: "no-store" },
      );
      const body = (await response.json()) as AnalyzeResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? `Analysis failed (${response.status})`);
      setAnalyses((current) => ({ ...current, [address]: body }));
      setLastSync(body.attribution.fetchedAt);
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [address]: error instanceof Error ? error.message : "Analysis failed",
      }));
    } finally {
      setLoading((current) => ({ ...current, [address]: false }));
    }
  }, []);

  const runTick = useCallback(async () => {
    setTickRunning(true);
    setTickError(null);
    try {
      const lastExecutionAt = Number(localStorage.getItem("apsis.lastSimulatedExecutionAt")) || null;
      const response = await fetch("/api/agent/tick", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ policy, network: mode, lastExecutionAt }),
      });
      const body = (await response.json()) as TickResponse & { error?: string };
      if (!response.ok) throw new Error(body.error ?? `Agent tick failed (${response.status})`);
      setTick(body);
      if (body.results.some((entry) => isTickEntry(entry) && entry.policy?.allowed && entry.policy.execution === "simulation_only")) {
        localStorage.setItem("apsis.lastSimulatedExecutionAt", String(Date.now()));
      }
      setLastSync(body.evaluatedAt);
    } catch (error) {
      setTickError(error instanceof Error ? error.message : "Agent tick failed");
    } finally {
      setTickRunning(false);
    }
  }, [policy, mode]);

  const bootstrapped = useRef(false);
  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    void analyze(selected);
  }, [analyze, selected]);

  // Kick the autonomous cycle once, only after the first analysis has landed.
  const tickStarted = useRef(false);
  useEffect(() => {
    if (tickStarted.current || !analyses[selected]) return;
    tickStarted.current = true;
    const timer = setTimeout(() => void runTick(), 1200);
    return () => clearTimeout(timer);
  }, [analyses, selected, runTick]);

  function selectPool(address: string) {
    setSelected(address);
    if (!analyses[address] && !loading[address]) void analyze(address);
  }

  function addPool(address: string) {
    setPools((current) =>
      current.some((pool) => pool.address === address)
        ? current
        : [...current, { address, venue: "Custom pool" }],
    );
    setSelected(address);
    void analyze(address);
  }

  const selectedAnalysis = analyses[selected] ?? null;
  const copy = TAB_COPY[tab];

  const guardEntries = (tick?.results ?? []).filter(isTickEntry);
  const flagged = guardEntries.filter((entry) => entry.recommendBlink);

  // Tick snapshots keep the watchlist populated for pools that have no full chart analysis yet.
  const tickFallbacks: Record<string, PoolFallback> = Object.fromEntries(
    guardEntries.map((entry) => [
      entry.pool.address,
      { name: entry.pool.name, price: entry.pool.priceUsd, status: entry.analysis.status },
    ]),
  );

  const chartCard = (
    <OrbitalRangeChart
      key={`${selected}-${selectedAnalysis?.attribution.fetchedAt ?? "pending"}`}
      address={selected}
      data={selectedAnalysis}
      loading={Boolean(loading[selected])}
      error={errors[selected] ?? null}
      onRetry={() => void analyze(selected)}
    />
  );

  const poolsCard = (
    <MonitoredPoolsCard
      pools={pools}
      selected={selected}
      analyses={analyses}
      fallbacks={tickFallbacks}
      loading={loading}
      errors={errors}
      onSelect={selectPool}
      onAnalyze={() => void analyze(selected)}
      onAdd={addPool}
      onOpenBlink={() => setBlinkOpen(true)}
    />
  );

  const auditCard = (
    <SentinelAuditLog
      tick={tick}
      running={tickRunning}
      error={tickError}
      onRunTick={() => void runTick()}
      onOpenBlink={() => setBlinkOpen(true)}
      policy={policy}
      onPolicyChange={setPolicy}
      network={mode}
    />
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        activeTab={tab}
        onTabChange={setTab}
        mode={mode}
        onModeChange={setMode}
      />

      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline bg-surface px-4 py-4 lg:px-8">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              Workspace · {mode === "mainnet" ? "Mainnet" : "Devnet"}
            </p>
            <h1 className="mt-0.5 text-[18px] font-semibold tracking-tight text-ink">
              {copy.title}
            </h1>
            <p className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-muted">
              {copy.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <WalletControl />
            <span className="tnum inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2 py-1 text-[10px] text-muted">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  tickRunning || Object.values(loading).some(Boolean) ? "bg-drift" : "bg-orbit"
                }`}
              />
              {tickRunning || Object.values(loading).some(Boolean)
                ? "syncing"
                : lastSync
                  ? `last sync ${fmtClock(lastSync)}`
                  : "idle"}
            </span>
            <AttributionBadge endpoints={selectedAnalysis?.attribution.endpointsUsed ?? []} />
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1440px] space-y-4 px-4 py-4 lg:px-8 lg:py-6">
          {tab === "overview" ? (
            <>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                {chartCard}
                {poolsCard}
              </div>
              {auditCard}
            </>
          ) : null}

          {tab === "pools" ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              {chartCard}
              {poolsCard}
            </div>
          ) : null}

          {tab === "blinks" ? (
            <>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Card className="flex flex-col">
                <CardHeader
                  eyebrow="Solana Actions"
                  title="Defensive guard Blink"
                  subtitle="GET returns the Blink card, POST returns an unsigned Jupiter swap transaction."
                  actions={
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setBlinkOpen(true)}
                      title="Open the interactive Blink preview"
                    >
                      <Icon name="bolt" className="h-3 w-3" />
                      Open Blink preview
                    </Button>
                  }
                />
                <div className="space-y-3 p-4">
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      {
                        method: "GET",
                        path: "/api/actions/guard",
                        detail: "Blink card metadata (title, icon, description, label, links).",
                      },
                      {
                        method: "POST",
                        path: "/api/actions/guard",
                        detail: "Body { account } → base64 VersionedTransaction (SOL → USDC).",
                      },
                      {
                        method: "GET",
                        path: "/actions.json",
                        detail: "Actions registry so Blink clients can resolve the rule.",
                      },
                    ].map((endpoint) => (
                      <div
                        key={endpoint.method}
                        className="rounded-lg border border-hairline bg-canvas p-3"
                      >
                        <p className="tnum text-[10px] font-medium uppercase tracking-[0.08em] text-ink">
                          {endpoint.method}
                        </p>
                        <p className="tnum mt-1 break-all text-[11px] text-ink">{endpoint.path}</p>
                        <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
                          {endpoint.detail}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-hairline">
                    <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
                      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
                        Guard recommendations
                      </p>
                      <span className="tnum text-[10px] text-muted">
                        {flagged.length}/{guardEntries.length || 0} flagged
                      </span>
                    </div>
                    {guardEntries.length === 0 ? (
                      <p className="px-3 py-6 text-center text-[11px] text-muted">
                        {tickRunning
                          ? "Running the autonomous cycle…"
                          : "Run an agent tick to populate guard recommendations."}
                      </p>
                    ) : (
                      <ul className="divide-y divide-hairline">
                        {guardEntries.map((entry) => (
                          <li
                            key={entry.pool.address}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-[11.5px] font-medium text-ink">
                                {entry.pool.name}
                              </span>
                              <span className="tnum text-[10px] text-muted">
                                {shortAddress(entry.pool.address, 6, 6)}
                              </span>
                            </span>
                            <span className="flex items-center gap-2">
                              <StatusPill status={entry.analysis.status} />
                              <span className="text-[9px] text-muted">{entry.policy?.execution ?? "manual"}</span>
                              <Button
                                size="sm"
                                variant={entry.recommendBlink ? "danger" : "secondary"}
                                onClick={() => setBlinkOpen(true)}
                              >
                                {entry.recommendBlink ? "Hedge now" : "Optional"}
                              </Button>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <p className="text-[10.5px] leading-relaxed text-muted">
                    Mode <span className="tnum text-ink">{mode}</span>: the guard reads wallet SOL
                    balance on {mode === "mainnet" ? "mainnet-beta" : "devnet"}, then routes the
                    defensive hedge through the Jupiter swap API. Jupiter liquidity is mainnet-only, so a
                    devnet demo returns a routing error instead of a fabricated transaction.
                  </p>
                </div>
              </Card>
              {poolsCard}
            </div>
            <AutoDelegatePolicyPanel policy={policy} onChange={setPolicy} network={mode} />
            <TelegramTestButton />
            </>
          ) : null}

          {tab === "logs" ? (
            <>
              {auditCard}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                {chartCard}
                {poolsCard}
              </div>
            </>
          ) : null}

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[10px] text-muted">
            <p>
              Market data: CoinGecko Analyst API · On-chain state: Solana · Routing: Jupiter swap API.
              All values are fetched live; nothing on this dashboard is mocked.
            </p>
            <p className="tnum">
              {mode === "mainnet" ? "solana:mainnet" : "solana:devnet"} · Apsis v0.2
            </p>
          </footer>
        </div>
      </main>

      <BlinkDrawer open={blinkOpen} onClose={() => setBlinkOpen(false)} mode={mode} />
    </div>
  );
}
