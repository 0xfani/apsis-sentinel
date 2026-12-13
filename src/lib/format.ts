const grouped = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

/**
 * Deterministic price formatting for table/terminal display.
 * Every value passed in must originate from a live API response.
 */
export function fmtPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1000) return grouped.format(value);
  if (abs >= 1) return value.toFixed(4);
  if (abs >= 0.01) return value.toFixed(5);
  if (abs === 0) return "0.00000000";
  const precise = value.toPrecision(4);
  return precise.includes("e") ? value.toExponential(2) : precise;
}

export function fmtUsdCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `$${compact.format(value)}`;
}

export function fmtPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function shortAddress(address: string, head = 4, tail = 4): string {
  if (address.length <= head + tail + 1) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

/** Unix seconds -> `MM-DD HH:00Z`, UTC and locale-independent (hydration safe). */
export function fmtChartTime(unixSeconds: number): string {
  const iso = new Date(unixSeconds * 1000).toISOString();
  return `${iso.slice(5, 10)} ${iso.slice(11, 13)}:00Z`;
}

/** ISO timestamp -> `YYYY-MM-DD HH:MM:SSZ`, UTC and locale-independent. */
export function fmtIsoTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toISOString().slice(0, 19).replace("T", " ") + "Z";
}

/** UTC clock label used for "last sync" chrome. */
export function fmtClock(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return `${parsed.toISOString().slice(11, 19)}Z`;
}
