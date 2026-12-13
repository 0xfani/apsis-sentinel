"use client";

import { useEffect, useRef, useState } from "react";
import { isTickEntry, type TickResponse } from "@/lib/types";
import type { AutoDelegatePolicy } from "@/lib/policy";
import AutoDelegatePolicyPanel from "./AutoDelegatePolicyPanel";
import { fmtIsoTimestamp, shortAddress } from "@/lib/format";
import {
  AttributionBadge,
  Button,
  Card,
  CardHeader,
  CitationPill,
  ErrorState,
  Icon,
  Skeleton,
  Spinner,
  StatusPill,
} from "./ui";

export default function SentinelAuditLog({
  tick,
  running,
  error,
  onRunTick,
  onOpenBlink,
  policy,
  onPolicyChange,
  network,
}: {
  tick: TickResponse | null;
  running: boolean;
  error: string | null;
  onRunTick: () => void;
  onOpenBlink: () => void;
  policy: AutoDelegatePolicy;
  onPolicyChange: (policy: AutoDelegatePolicy) => void;
  network: "mainnet" | "devnet";
}) {
  const entries = tick?.results ?? [];
  const evaluated = entries.filter(isTickEntry);
  const counts = {
    inOrbit: evaluated.filter((entry) => entry.analysis.status === "IN_ORBIT").length,
    drift: evaluated.filter((entry) => entry.analysis.status === "DRIFT_WARNING").length,
    out: evaluated.filter((entry) => entry.analysis.status === "OUT_OF_RANGE").length,
  };
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [polling, setPolling] = useState("manual");
  const lastAlerted = useRef<string | null>(null);
  const originalTitle = useRef("");
  const alerting = useRef(false);
  const titleTimer = useRef<number | null>(null);

  useEffect(() => {
    originalTitle.current = document.title;
    return () => {
      if (titleTimer.current !== null) window.clearInterval(titleTimer.current);
      document.title = originalTitle.current || "Apsis";
    };
  }, []);

  useEffect(() => {
    if (polling === "manual") return;
    const timer = window.setInterval(onRunTick, Number(polling) * 1000);
    return () => window.clearInterval(timer);
  }, [polling, onRunTick]);

  useEffect(() => {
    if (!tick || !alertsEnabled || lastAlerted.current === tick.evaluatedAt) return;
    const flagged = tick.results.filter(isTickEntry).filter((entry) => entry.analysis.status !== "IN_ORBIT");
    if (!flagged.length) return;
    lastAlerted.current = tick.evaluatedAt;
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("⚠️ [ALERT] Apsis", { body: flagged.map((entry) => `${entry.pool.name}: ${entry.analysis.status}`).join(" · ") });
    }
    try {
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = 660;
      gain.gain.setValueAtTime(0.035, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + 0.18);
      oscillator.onended = () => void audio.close();
    } catch { /* Audio can be unavailable until a user gesture. */ }
    alerting.current = true;
    let showAlert = true;
    document.title = "⚠️ [ALERT] Apsis";
    if (titleTimer.current === null) {
      titleTimer.current = window.setInterval(() => {
        document.title = showAlert ? "⚠️ [ALERT] Apsis" : (originalTitle.current || "Apsis");
        showAlert = !showAlert;
      }, 700);
    }
  }, [tick, alertsEnabled]);

  function acknowledgeAlert() {
    alerting.current = false;
    if (titleTimer.current !== null) window.clearInterval(titleTimer.current);
    titleTimer.current = null;
    document.title = originalTitle.current || "Apsis";
  }

  async function toggleAlerts() {
    if (!alertsEnabled && "Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission();
    }
    const next = !alertsEnabled;
    setAlertsEnabled(next);
    if (!next) acknowledgeAlert();
  }

  return (
    <Card className="flex flex-col">
      <CardHeader
        eyebrow="Autonomous telemetry"
        title="Sentinel audit log"
        subtitle={
          <span className="tnum">
            POST /api/agent/tick · {entries.length} pool evaluations per cycle
            {tick ? ` · evaluated ${fmtIsoTimestamp(tick.evaluatedAt)}` : ""}
          </span>
        }
        actions={
          <>
            <AttributionBadge
              endpoints={evaluated[0]?.attribution.endpointsUsed ?? []}
              fetchedAt={evaluated[0]?.attribution.fetchedAt}
            />
            <Button size="sm" variant="primary" onClick={onRunTick} disabled={running}>
              {running ? <Spinner /> : <Icon name="bolt" className="h-3 w-3" />}
              Run agent tick
            </Button>
            <label className="flex items-center gap-1 text-[9px] text-muted">
              <input type="checkbox" checked={alertsEnabled} onChange={() => void toggleAlerts()} />
              Enable Browser Alerts
            </label>
            <select aria-label="Live polling interval" value={polling} onChange={(event) => setPolling(event.target.value)} className="rounded-md border border-hairline bg-surface px-1.5 py-1 text-[9px] text-muted">
              <option value="manual">Manual</option><option value="30">30s</option><option value="60">60s</option>
            </select>
            {alertsEnabled ? <Button size="sm" onClick={acknowledgeAlert}>Acknowledge alert</Button> : null}
          </>
        }
      />

      <details className="border-b border-hairline px-4 py-3">
        <summary className="cursor-pointer text-[10px] font-medium uppercase tracking-[0.1em] text-muted">Auto-Delegate Policy Guardrails</summary>
        <div className="mt-3"><AutoDelegatePolicyPanel policy={policy} onChange={onPolicyChange} network={network} /></div>
      </details>

      {error ? (
        <div className="px-4 py-3">
          <ErrorState message={error} onRetry={onRunTick} />
        </div>
      ) : null}

      {running && !tick ? (
        <ul className="divide-y divide-hairline">
          {[0, 1, 2].map((row) => (
            <li key={row} className="flex items-center gap-4 px-4 py-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 flex-1" />
              <Skeleton className="h-3 w-16" />
            </li>
          ))}
        </ul>
      ) : null}

      {!running && !tick && !error ? (
        <div className="px-4 py-8 text-center">
          <p className="text-xs text-muted">
            No telemetry yet. Run a tick to evaluate every monitored pool against live CoinGecko
            data.
          </p>
        </div>
      ) : null}

      {entries.length > 0 ? (
        <ul className="divide-y divide-hairline">
          {entries.map((entry, index) => {
            if (!isTickEntry(entry)) {
              return (
                <li
                  key={`${entry.pool}-${index}`}
                  className="grid gap-2 px-4 py-3 md:grid-cols-[104px_160px_120px_1fr_auto] md:items-start md:gap-4"
                >
                  <span className="tnum text-[10px] text-muted">
                    {tick ? fmtIsoTimestamp(tick.evaluatedAt) : "—"}
                  </span>
                  <span className="tnum text-[10.5px] text-ink">{shortAddress(entry.pool, 6, 6)}</span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-out">
                    fetch_failed
                  </span>
                  <span className="text-[10.5px] leading-relaxed text-muted">{entry.error}</span>
                  <span />
                </li>
              );
            }

            return (
              <li
                key={`${entry.pool.address}-${index}`}
                className="grid gap-2 px-4 py-3 md:grid-cols-[104px_160px_120px_1fr_auto] md:items-start md:gap-4"
              >
                <span className="tnum text-[10px] text-muted">
                  {tick ? fmtIsoTimestamp(tick.evaluatedAt) : "—"}
                </span>

                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] font-medium text-ink">
                    {entry.pool.name}
                  </span>
                  <span className="tnum block truncate text-[10px] text-muted">
                    {entry.pool.dex} · {shortAddress(entry.pool.address, 6, 6)}
                  </span>
                </span>

                <span>
                  <StatusPill status={entry.analysis.status} />
                  <span className="tnum mt-1 block text-[9.5px] text-muted">
                    ATR {entry.analysis.atr24h.toPrecision(3)}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="tnum block break-words text-[10.5px] leading-relaxed text-ink/80">
                    {entry.analysis.rationale}
                  </span>
                  {entry.policy ? <span className="mt-1 block text-[9.5px] leading-relaxed text-muted">Policy: {entry.policy.execution} · {entry.policy.reason}</span> : null}
                  <span className="mt-1.5 flex flex-wrap gap-1">
                    {entry.attribution.endpointsUsed.map((endpoint) => (
                      <CitationPill key={endpoint} path={endpoint} />
                    ))}
                  </span>
                </span>

                <span className="flex flex-col items-start gap-1 md:items-end">
                  <Button
                    size="sm"
                    variant={entry.recommendBlink ? "danger" : "secondary"}
                    onClick={onOpenBlink}
                    title={
                      entry.recommendBlink
                        ? "Open the Blink preview for a defensive SOL→USDC hedge"
                        : "Range is healthy — hedge is optional"
                    }
                  >
                    <Icon name="shield" className="h-3 w-3" />
                    Execute Guard Blink
                  </Button>
                  <span className="tnum text-[9px] uppercase tracking-[0.08em] text-muted">
                    {entry.recommendBlink ? "recommended" : "optional"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {tick ? (
        <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-hairline px-4 py-2.5 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-orbit" /> {counts.inOrbit} in orbit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-drift" /> {counts.drift} drift warning
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-out" /> {counts.out} out of range
          </span>
          <span className="tnum ml-auto">
            next cycle available on demand · {evaluated.length}/{entries.length} pools grounded
          </span>
        </footer>
      ) : null}
    </Card>
  );
}
