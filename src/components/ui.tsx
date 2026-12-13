"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { OrbitStatus } from "@/lib/volatility";

/* ------------------------------------------------------------------ */
/* Cards                                                              */
/* ------------------------------------------------------------------ */

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-hairline bg-surface ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline px-5 py-4">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-0.5 truncate text-[15px] font-medium tracking-tight text-ink">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-1 text-xs leading-relaxed text-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Status + attribution                                               */
/* ------------------------------------------------------------------ */

const STATUS_STYLES: Record<
  OrbitStatus,
  { label: string; className: string; dot: string }
> = {
  IN_ORBIT: {
    label: "IN_ORBIT",
    className: "bg-orbit-bg text-orbit border-orbit/25",
    dot: "bg-orbit",
  },
  DRIFT_WARNING: {
    label: "DRIFT_WARNING",
    className: "bg-drift-bg text-drift border-drift/25",
    dot: "bg-drift",
  },
  OUT_OF_RANGE: {
    label: "OUT_OF_RANGE",
    className: "bg-out-bg text-out border-out/25",
    dot: "bg-out",
  },
};

export function StatusPill({
  status,
  className = "",
}: {
  status: OrbitStatus;
  className?: string;
}) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${style.className} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

export function AttributionBadge({
  endpoints,
  fetchedAt,
}: {
  endpoints: string[];
  fetchedAt?: string;
}) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noopener noreferrer"
      title={
        fetchedAt
          ? `CoinGecko Analyst API · fetched ${fetchedAt}\n${endpoints.join("\n")}`
          : "CoinGecko Analyst API"
      }
      className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2 py-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted transition-colors hover:border-hairline-strong hover:text-ink"
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      Powered by CoinGecko API
    </a>
  );
}

/** Clickable endpoint citation. Click copies the exact path that was queried. */
export function CitationPill({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(timer);
  }, [copied]);

  const endpoint = path.split("?")[0] ?? path;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`https://pro-api.coingecko.com/api/v3${path}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={`Copy full CoinGecko endpoint: ${path}`}
      className="inline-flex max-w-full items-center gap-1 rounded-md border border-hairline bg-canvas px-1.5 py-0.5 text-[10px] text-muted transition-colors hover:border-hairline-strong hover:text-ink"
    >
      <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
        {copied ? (
          <path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <>
            <rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M15 5H6a1 1 0 0 0-1 1v9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
      </svg>
      <span className="tnum truncate">{copied ? "copied" : endpoint}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback states                                                    */
/* ------------------------------------------------------------------ */

export function Spinner({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-[#F4F4F5] ${className}`}
    />
  );
}

export function ErrorState({
  message,
  onRetry,
  compact = false,
}: {
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center gap-3 rounded-lg border border-out/25 bg-out-bg px-3 py-2 text-out ${
        compact ? "text-[11px]" : "text-xs"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 7v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="12" cy="16.5" r="1.1" fill="currentColor" />
      </svg>
      <span className="min-w-0 flex-1 break-words">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md border border-out/30 bg-surface px-2 py-1 text-[10px] font-medium uppercase tracking-[0.08em] text-out transition-colors hover:bg-out hover:text-surface"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                            */
/* ------------------------------------------------------------------ */

export function Button({
  children,
  onClick,
  variant = "secondary",
  size = "md",
  disabled = false,
  type = "button",
  title,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
  className?: string;
}) {
  const variants: Record<string, string> = {
    primary:
      "bg-ink text-canvas border-ink hover:bg-[#27272A] disabled:hover:bg-ink",
    secondary:
      "bg-surface text-ink border-hairline hover:border-hairline-strong hover:bg-canvas",
    ghost: "bg-transparent text-muted border-transparent hover:text-ink hover:bg-canvas",
    danger:
      "bg-surface text-out border-out/30 hover:bg-out hover:text-surface hover:border-out",
  };
  const sizes = {
    sm: "px-2 py-1 text-[10px] gap-1",
    md: "px-3 py-1.5 text-[11px] gap-1.5",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center justify-center rounded-md border font-medium uppercase tracking-[0.08em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Icons                                                              */
/* ------------------------------------------------------------------ */

export type IconName =
  | "overview"
  | "pools"
  | "shield"
  | "logs"
  | "bolt"
  | "plus"
  | "refresh"
  | "external"
  | "close"
  | "chart"
  | "wallet"
  | "search";

export function Icon({
  name,
  className = "h-3.5 w-3.5",
}: {
  name: IconName;
  className?: string;
}) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {name === "overview" && (
        <g {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </g>
      )}
      {name === "pools" && (
        <g {...common}>
          <ellipse cx="12" cy="12" rx="9" ry="4.6" transform="rotate(-24 12 12)" />
          <circle cx="5.4" cy="16" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="18.6" cy="8" r="1.7" fill="currentColor" stroke="none" />
        </g>
      )}
      {name === "shield" && (
        <g {...common}>
          <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </g>
      )}
      {name === "logs" && (
        <g {...common}>
          <path d="M4 6h16M4 12h16M4 18h10" />
        </g>
      )}
      {name === "bolt" && (
        <path d="M13 3L5 14h5l-1 7 8-11h-5l1-7z" {...common} />
      )}
      {name === "plus" && <path d="M12 5v14M5 12h14" {...common} />}
      {name === "refresh" && (
        <g {...common}>
          <path d="M20 11a8 8 0 1 0-2.6 6" />
          <path d="M20 5v6h-6" />
        </g>
      )}
      {name === "external" && (
        <g {...common}>
          <path d="M14 4h6v6" />
          <path d="M10 14L20 4" />
          <path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
        </g>
      )}
      {name === "close" && <path d="M6 6l12 12M18 6L6 18" {...common} />}
      {name === "chart" && (
        <g {...common}>
          <path d="M4 4v16h16" />
          <path d="M7 14l4-4 3 3 4-6" />
        </g>
      )}
      {name === "wallet" && (
        <g {...common}>
          <rect x="3" y="6" width="18" height="13" rx="2.5" />
          <path d="M3 10h18" />
          <circle cx="16.5" cy="14.5" r="1.1" fill="currentColor" stroke="none" />
        </g>
      )}
      {name === "search" && (
        <g {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </g>
      )}
    </svg>
  );
}
