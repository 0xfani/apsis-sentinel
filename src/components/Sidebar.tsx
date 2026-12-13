"use client";

import { Icon, type IconName } from "./ui";

export type TabKey = "overview" | "pools" | "blinks" | "logs";
export type NetworkMode = "mainnet" | "devnet";

export const NAV_ITEMS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: "overview", label: "Overview", icon: "overview" },
  { key: "pools", label: "Monitored Pools", icon: "pools" },
  { key: "blinks", label: "Blinks Guard", icon: "shield" },
  { key: "logs", label: "Audit Logs", icon: "logs" },
];

/** Custom monochrome mark: a tilted elliptical orbit with the two apsis dots. */
export function ApsisMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} role="img" aria-label="Apsis logo">
      <g transform="rotate(-28 14 14)">
        <ellipse
          cx="14"
          cy="14"
          rx="11"
          ry="5.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <circle cx="25" cy="14" r="1.9" fill="currentColor" />
        <circle cx="3" cy="14" r="1.9" fill="currentColor" />
      </g>
    </svg>
  );
}

export default function Sidebar({
  activeTab,
  onTabChange,
  mode,
  onModeChange,
}: {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  mode: NetworkMode;
  onModeChange: (mode: NetworkMode) => void;
}) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-hairline bg-surface md:sticky md:top-0 md:h-screen md:w-[220px] md:border-b-0 md:border-r">
      {/* Wordmark */}
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-5">
        <ApsisMark className="h-7 w-7 text-ink" />
        <div className="leading-none">
          <p className="text-[15px] font-semibold tracking-tight text-ink">Apsis</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-muted">
            LP Sentinel
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Primary"
        className="flex gap-1 overflow-x-auto px-2 pb-3 md:flex-col md:gap-0.5 md:overflow-visible"
      >
        {NAV_ITEMS.map((item) => {
          const active = item.key === activeTab;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onTabChange(item.key)}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] transition-colors ${
                active
                  ? "bg-[#F4F4F5] font-medium text-ink"
                  : "text-muted hover:bg-canvas hover:text-ink"
              }`}
            >
              <Icon
                name={item.icon}
                className={`h-3.5 w-3.5 ${active ? "text-ink" : "text-muted"}`}
              />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="hidden flex-1 md:block" />

      {/* Network mode */}
      <div className="border-t border-hairline px-3 py-3">
        <p className="px-1 pb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
          Network
        </p>
        <div
          role="group"
          aria-label="Network mode"
          className="flex rounded-lg border border-hairline bg-canvas p-0.5"
        >
          {(["mainnet", "devnet"] as const).map((option) => {
            const active = option === mode;
            return (
              <button
                key={option}
                type="button"
                onClick={() => onModeChange(option)}
                aria-pressed={active}
                className={`flex-1 rounded-[6px] px-2 py-1.5 text-[10.5px] font-medium uppercase tracking-[0.08em] transition-colors ${
                  active
                    ? "bg-surface text-ink shadow-[0_1px_2px_rgba(9,9,11,0.06)] ring-1 ring-hairline"
                    : "text-muted hover:text-ink"
                }`}
              >
                <span
                  className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${
                    active ? "bg-orbit" : "bg-[#D4D4D8]"
                  }`}
                />
                {option === "mainnet" ? "Mainnet" : "Devnet"}
              </button>
            );
          })}
        </div>
        <p className="tnum mt-2 px-1 text-[9.5px] leading-relaxed text-muted">
          {mode === "mainnet"
            ? "RPC · api.mainnet-beta.solana.com"
            : "RPC · api.devnet.solana.com"}
        </p>
        <p className="mt-3 px-1 text-[9.5px] uppercase tracking-[0.12em] text-[#A1A1AA]">
          Phase 2 · v0.2
        </p>
      </div>
    </aside>
  );
}
