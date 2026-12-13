"use client";

import { useMemo, useState, type MouseEvent } from "react";
import type { AnalyzeResponse } from "@/lib/types";
import type { OrbitStatus, RangeBand } from "@/lib/volatility";
import { fmtChartTime, fmtPct, fmtPrice, fmtUsdCompact } from "@/lib/format";
import {
  AttributionBadge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  Icon,
  Skeleton,
  Spinner,
  StatusPill,
} from "./ui";

const CHART_W = 760;
const CHART_H = 260;
const PAD = { l: 4, r: 86, t: 16, b: 26 };

/** Fraction of band width treated as "near the edge" when simulating drift. */
const EDGE_PROXIMITY = 0.12;

const BANDS: { key: RangeBand; label: string; confidence: string }[] = [
  { key: "conservative", label: "Conservative", confidence: "95%" },
  { key: "balanced", label: "Balanced", confidence: "68%" },
  { key: "aggressive", label: "Aggressive", confidence: "50%" },
];

interface CustomRangeVerdict {
  status: OrbitStatus;
  headline: string;
  detail: string;
}

/** Deterministic evaluation of a user-simulated LP range against the live spot price. */
function evaluateCustomRange(
  price: number,
  min: number,
  max: number,
): CustomRangeVerdict | null {
  if (!Number.isFinite(price) || !Number.isFinite(min) || !Number.isFinite(max)) return null;
  if (min <= 0 || max <= 0 || min >= max) return null;

  const span = max - min;
  const outside = price < min || price > max;
  const exit = price < min ? price - min : price > max ? price - max : 0;

  if (outside) {
    return {
      status: "OUT_OF_RANGE",
      headline: "Spot has exited your simulated range",
      detail: `Spot ${fmtPrice(price)} is ${fmtPct((Math.abs(exit) / price) * 100)} ${
        price < min ? "below periapsis" : "above apoapsis"
      } (${fmtPrice(price < min ? min : max)}). All liquidity is single-sided — a Guard Blink hedge is recommended.`,
    };
  }

  const edgeDistance = Math.min(price - min, max - price);
  const edgeRatio = span > 0 ? edgeDistance / span : 0;
  const nearest = price - min < max - price ? "periapsis" : "apoapsis";
  const warning = edgeRatio < EDGE_PROXIMITY;

  return {
    status: warning ? "DRIFT_WARNING" : "IN_ORBIT",
    headline: warning ? "Drift alert armed" : "Spot is inside your simulated range",
    detail: `Spot ${fmtPrice(price)} is ${fmtPct((edgeDistance / price) * 100)} from your ${nearest} — ${fmtPct(edgeRatio * 100, 1)} of band width. ${
      warning ? "Crossing the edge is within one volatility step." : "No rebalance required."
    }`,
  };
}

function inputValue(value: number): string {
  if (!Number.isFinite(value)) return "";
  return value >= 1 ? value.toFixed(4) : value.toPrecision(5);
}

export default function OrbitalRangeChart({
  address,
  data,
  loading,
  error,
  onRetry,
}: {
  address: string;
  data: AnalyzeResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const [band, setBand] = useState<RangeBand>("balanced");
  const [draft, setDraft] = useState<{ min: string; max: string } | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const range = data?.analysis.ranges[band] ?? null;
  const currentPrice = data?.analysis.currentPrice ?? null;

  // The simulator follows the selected band until the user overrides a field; the chart is
  // remounted whenever a new analysis lands, so no effect-driven reset is needed.
  const userMin = draft?.min ?? (range ? inputValue(range.lower) : "");
  const userMax = draft?.max ?? (range ? inputValue(range.upper) : "");
  const minNum = Number(userMin);
  const maxNum = Number(userMax);

  const verdict =
    currentPrice !== null && userMin !== "" && userMax !== ""
      ? evaluateCustomRange(currentPrice, minNum, maxNum)
      : null;

  function selectBand(next: RangeBand) {
    setBand(next);
    setDraft(null);
  }

  function resetSimulator() {
    setDraft(null);
  }

  const plot = useMemo(() => {
    if (!data || data.candles.length < 2) return null;
    const { candles, analysis } = data;
    const bounds = analysis.ranges[band];

    const candidates: number[] = [
      ...candles.map((candle) => candle.low),
      ...candles.map((candle) => candle.high),
      bounds.lower,
      bounds.upper,
    ];
    if (Number.isFinite(minNum) && minNum > 0) candidates.push(minNum);
    if (Number.isFinite(maxNum) && maxNum > 0) candidates.push(maxNum);

    const rawMin = Math.min(...candidates);
    const rawMax = Math.max(...candidates);
    const spread = Math.max(rawMax - rawMin, Math.abs(rawMax) * 1e-6, 1e-9);
    const min = rawMin - spread * 0.06;
    const max = rawMax + spread * 0.06;

    const innerW = CHART_W - PAD.l - PAD.r;
    const innerH = CHART_H - PAD.t - PAD.b;
    const lastIndex = candles.length - 1;

    const xFor = (index: number) => PAD.l + (index / lastIndex) * innerW;
    const yFor = (value: number) => PAD.t + (1 - (value - min) / (max - min)) * innerH;

    const points = candles.map((candle, index) => ({
      x: xFor(index),
      y: yFor(candle.close),
      value: candle.close,
      timestamp: candle.timestamp,
    }));

    const line = points
      .map((point, i) => `${i === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
      .join(" ");

    return {
      points,
      line,
      area: `${line} L${xFor(lastIndex).toFixed(2)} ${CHART_H - PAD.b} L${PAD.l} ${CHART_H - PAD.b} Z`,
      ticks: Array.from({ length: 4 }, (_, i) => {
        const value = min + ((max - min) * i) / 3;
        return { value, y: yFor(value) };
      }),
      xLabels: [0, Math.floor(lastIndex / 2), lastIndex].map((index) => ({
        x: xFor(index),
        label: fmtChartTime(candles[index]!.timestamp),
        anchor:
          index === 0
            ? ("start" as const)
            : index === lastIndex
              ? ("end" as const)
              : ("middle" as const),
      })),
      apoapsisY: yFor(bounds.upper),
      periapsisY: yFor(bounds.lower),
      userTopY:
        Number.isFinite(maxNum) && maxNum > min ? yFor(Math.min(maxNum, max)) : null,
      userBottomY:
        Number.isFinite(minNum) && minNum > 0 ? yFor(Math.max(minNum, min)) : null,
    };
  }, [data, band, minNum, maxNum]);

  const hovered = plot && hover !== null ? (plot.points[hover] ?? null) : null;

  function handleMove(event: MouseEvent<SVGSVGElement>) {
    if (!plot) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * CHART_W;
    const innerW = CHART_W - PAD.l - PAD.r;
    const ratio = Math.min(1, Math.max(0, (x - PAD.l) / innerW));
    setHover(Math.round(ratio * (plot.points.length - 1)));
  }

  const poolLabel = data ? data.pool.name : address;

  return (
    <Card className="flex flex-col">
      <CardHeader
        eyebrow="Orbital range · 7d"
        title={<span className="tnum">{poolLabel}</span>}
        subtitle={
          data ? (
            <span className="tnum">
              {data.pool.dex.toUpperCase()} · {data.pool.baseToken.symbol || "—"}/
              {data.pool.quoteToken.symbol || "—"} · {data.candles.length} hourly candles
            </span>
          ) : (
            "Awaiting the first CoinGecko pool analysis"
          )
        }
        actions={
          <>
            <AttributionBadge
              endpoints={data?.attribution.endpointsUsed ?? []}
              fetchedAt={data?.attribution.fetchedAt}
            />
            <Button size="sm" variant="secondary" onClick={onRetry} disabled={loading}>
              {loading ? <Spinner /> : <Icon name="refresh" className="h-3 w-3" />}
              Refresh
            </Button>
          </>
        }
      />

      {/* Metric strip — every value is derived from the live analysis response. */}
      <div className="grid grid-cols-2 gap-px border-b border-hairline bg-hairline sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Spot", value: fmtPrice(currentPrice) },
          { label: "24h ATR", value: fmtPrice(data?.analysis.atr24h) },
          { label: "Hourly sigma", value: data ? fmtPct(data.analysis.hourlySigma * 100, 4) : "—" },
          {
            label: "24h proj. vol",
            value: data ? fmtPct(data.analysis.projectedVolatility * 100, 3) : "—",
          },
          {
            label: "In balanced band",
            value: data ? fmtPct(data.analysis.historicalInRangePercent, 1) : "—",
          },
          { label: "Reserve", value: data ? fmtUsdCompact(data.pool.reserveUsd) : "—" },
        ].map((metric) => (
          <div key={metric.label} className="bg-surface px-4 py-3">
            <p className="text-[9.5px] uppercase tracking-[0.12em] text-muted">{metric.label}</p>
            <p className="tnum mt-1 text-[13px] font-medium text-ink">{metric.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        {/* Risk profile switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Risk profile"
            className="inline-flex rounded-lg border border-hairline bg-canvas p-0.5"
          >
            {BANDS.map((option) => {
              const active = option.key === band;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => selectBand(option.key)}
                  aria-pressed={active}
                  className={`rounded-[6px] px-2.5 py-1.5 text-[11px] transition-colors ${
                    active
                      ? "bg-surface font-medium text-ink shadow-[0_1px_2px_rgba(9,9,11,0.06)] ring-1 ring-hairline"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                  <span className="tnum ml-1.5 text-[10px] text-muted">{option.confidence}</span>
                </button>
              );
            })}
          </div>
          {range ? (
            <p className="tnum text-[10.5px] text-muted">
              band {fmtPrice(range.lower)} – {fmtPrice(range.upper)}
            </p>
          ) : null}
        </div>

        {/* Chart */}
        {loading && !data ? (
          <div className="flex h-[260px] flex-col justify-end gap-2">
            <div className="flex items-center gap-2 text-[11px] text-muted">
              <Spinner /> Fetching 168 hourly candles from CoinGecko…
            </div>
            <Skeleton className="h-[220px] w-full" />
          </div>
        ) : error && !data ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : plot ? (
          <div className="relative">
            <svg
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              className="h-[260px] w-full touch-none"
              role="img"
              aria-label="Seven day hourly pool price with apoapsis and periapsis bounds"
              onMouseMove={handleMove}
              onMouseLeave={() => setHover(null)}
            >
              {/* grid + y ticks */}
              {plot.ticks.map((tick) => (
                <g key={tick.y}>
                  <line
                    x1={PAD.l}
                    x2={CHART_W - PAD.r}
                    y1={tick.y}
                    y2={tick.y}
                    stroke="#F4F4F5"
                    strokeWidth="1"
                  />
                  <text
                    x={CHART_W - PAD.r + 8}
                    y={tick.y + 3}
                    className="tnum"
                    fontSize="9"
                    fill="#A1A1AA"
                  >
                    {fmtPrice(tick.value)}
                  </text>
                </g>
              ))}

              {/* simulated LP range */}
              {plot.userTopY !== null && plot.userBottomY !== null ? (
                <rect
                  x={PAD.l}
                  width={CHART_W - PAD.l - PAD.r}
                  y={Math.min(plot.userTopY, plot.userBottomY)}
                  height={Math.abs(plot.userBottomY - plot.userTopY)}
                  fill="#09090B"
                  fillOpacity="0.035"
                  stroke="#71717A"
                  strokeOpacity="0.45"
                  strokeDasharray="3 3"
                />
              ) : null}

              <path d={plot.area} fill="#09090B" fillOpacity="0.04" />
              <path
                d={plot.line}
                fill="none"
                stroke="#09090B"
                strokeWidth="1.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Apoapsis / Periapsis */}
              <line
                x1={PAD.l}
                x2={CHART_W - PAD.r}
                y1={plot.apoapsisY}
                y2={plot.apoapsisY}
                stroke="#09090B"
                strokeOpacity="0.55"
                strokeWidth="1"
                strokeDasharray="5 4"
              />
              <circle cx={CHART_W - PAD.r} cy={plot.apoapsisY} r="2.4" fill="#09090B" />
              <text
                x={PAD.l + 4}
                y={plot.apoapsisY - 5}
                fontSize="9"
                fill="#09090B"
                className="tnum"
              >
                APOAPSIS · MAX {fmtPrice(range?.upper ?? 0)}
              </text>

              <line
                x1={PAD.l}
                x2={CHART_W - PAD.r}
                y1={plot.periapsisY}
                y2={plot.periapsisY}
                stroke="#71717A"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <circle cx={CHART_W - PAD.r} cy={plot.periapsisY} r="2.4" fill="#71717A" />
              <text
                x={PAD.l + 4}
                y={plot.periapsisY + 12}
                fontSize="9"
                fill="#71717A"
                className="tnum"
              >
                PERIAPSIS · MIN {fmtPrice(range?.lower ?? 0)}
              </text>

              {/* x ticks */}
              {plot.xLabels.map((label) => (
                <text
                  key={label.x}
                  x={label.x}
                  y={CHART_H - 8}
                  fontSize="9"
                  fill="#A1A1AA"
                  textAnchor={label.anchor}
                  className="tnum"
                >
                  {label.label}
                </text>
              ))}

              {/* crosshair */}
              {hovered ? (
                <g>
                  <line
                    x1={hovered.x}
                    x2={hovered.x}
                    y1={PAD.t}
                    y2={CHART_H - PAD.b}
                    stroke="#D4D4D8"
                    strokeWidth="1"
                  />
                  <circle
                    cx={hovered.x}
                    cy={hovered.y}
                    r="3.2"
                    fill="#09090B"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                </g>
              ) : null}
            </svg>

            {hovered ? (
              <div
                className="pointer-events-none absolute z-10 rounded-md border border-hairline bg-surface px-2 py-1 shadow-[0_2px_8px_rgba(9,9,11,0.08)]"
                style={{
                  left: `${(hovered.x / CHART_W) * 100}%`,
                  top: `${(hovered.y / CHART_H) * 100}%`,
                  transform:
                    hovered.x > CHART_W * 0.62
                      ? "translate(-100%, -130%)"
                      : "translate(8px, -130%)",
                }}
              >
                <p className="tnum text-[11px] font-medium text-ink">{fmtPrice(hovered.value)}</p>
                <p className="tnum text-[9.5px] text-muted">{fmtChartTime(hovered.timestamp)}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {error && data ? <ErrorState message={error} onRetry={onRetry} compact /> : null}

        {/* Active range simulator */}
        <div className="rounded-lg border border-hairline bg-canvas p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
              Active range simulator
            </p>
            <button
              type="button"
              onClick={resetSimulator}
              disabled={!range}
              className="text-[10px] uppercase tracking-[0.08em] text-muted underline-offset-2 transition-colors hover:text-ink hover:underline disabled:opacity-40"
            >
              use {band} bounds
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            {[
              {
                label: "Your Min Price",
                value: userMin,
                set: (v: string) => setDraft({ min: v, max: userMax }),
              },
              {
                label: "Your Max Price",
                value: userMax,
                set: (v: string) => setDraft({ min: userMin, max: v }),
              },
            ].map((field) => (
              <label key={field.label} className="block">
                <span className="text-[9.5px] uppercase tracking-[0.1em] text-muted">
                  {field.label}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={field.value}
                  onChange={(event) => field.set(event.target.value)}
                  placeholder="0.0000"
                  className="tnum mt-1 w-full rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] text-ink outline-none transition-colors placeholder:text-[#A1A1AA] focus:border-ink"
                />
              </label>
            ))}
          </div>

          {userMin !== "" && userMax !== "" && !verdict ? (
            <p className="mt-2 text-[10.5px] text-muted">
              Enter a positive min below max to simulate drift against live spot.
            </p>
          ) : null}

          {verdict ? (
            <div
              className={`mt-3 flex flex-wrap items-start gap-2 rounded-md border px-2.5 py-2 ${
                verdict.status === "IN_ORBIT"
                  ? "border-orbit/25 bg-orbit-bg"
                  : verdict.status === "DRIFT_WARNING"
                    ? "border-drift/25 bg-drift-bg"
                    : "border-out/25 bg-out-bg"
              }`}
            >
              <StatusPill status={verdict.status} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-ink">{verdict.headline}</p>
                <p className="tnum mt-0.5 text-[10.5px] leading-relaxed text-muted">
                  {verdict.detail}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[1.5px] w-4 bg-ink" /> Hourly close
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[1.5px] w-4 border-t border-dashed border-ink" /> Apoapsis (Max
            Price)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[1.5px] w-4 border-t border-dotted border-muted" /> Periapsis (Min
            Price)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[2px] border border-dashed border-muted bg-ink/5" />{" "}
            Your simulated range
          </span>
          {data ? (
            <span className="tnum ml-auto">
              {fmtChartTime(data.candles[0]!.timestamp)} →{" "}
              {fmtChartTime(data.candles[data.candles.length - 1]!.timestamp)}
            </span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
