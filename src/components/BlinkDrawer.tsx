"use client";

import { useEffect, useState } from "react";
import type { BlinkMetadataResponse } from "@/lib/types";
import type { NetworkMode } from "./Sidebar";
import { Button, ErrorState, Icon, Skeleton, Spinner } from "./ui";
import { useWallet } from "@/lib/wallet";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

interface BuiltTransaction {
  transaction: string;
  message: string;
}

export default function BlinkDrawer({
  open,
  onClose,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  mode: NetworkMode;
}) {
  const [metadata, setMetadata] = useState<BlinkMetadataResponse | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [account, setAccount] = useState("");
  const [building, setBuilding] = useState(false);
  const [built, setBuilt] = useState<BuiltTransaction | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const wallet = useWallet();

  // Metadata is fetched after the first await so no state is set synchronously in the effect.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/actions/guard", { cache: "no-store" });
        const body = (await response.json()) as BlinkMetadataResponse & { error?: string };
        if (!response.ok) throw new Error(body.error ?? `Blink metadata failed (${response.status})`);
        if (!cancelled) {
          setMetadata(body);
          setMetaError(null);
        }
      } catch (error) {
        if (!cancelled) setMetaError(error instanceof Error ? error.message : "Blink metadata failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, reloadKey]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function buildTransaction() {
    const owner = (wallet.address ?? account).trim();
    if (!BASE58.test(owner)) {
      setBuildError("Enter the wallet address you will sign with (base58, 32–44 chars).");
      return;
    }
    setBuilding(true);
    setBuildError(null);
    setBuilt(null);
    try {
      const response = await fetch("/api/actions/guard", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ account: owner, network: mode }),
      });
      const body = (await response.json()) as Partial<BuiltTransaction> & { error?: string };
      if (!response.ok || !body.transaction) {
        throw new Error(body.error ?? `Transaction build failed (${response.status})`);
      }
      setBuilt({ transaction: body.transaction, message: body.message ?? "Review and sign." });
    } catch (error) {
      setBuildError(error instanceof Error ? error.message : "Transaction build failed");
    } finally {
      setBuilding(false);
    }
  }

  async function copyTransaction() {
    if (!built) return;
    try {
      await navigator.clipboard.writeText(built.transaction);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  }

  async function signAndExecute() {
    if (!built) return;
    setSending(true);
    setBuildError(null);
    setSignature(null);
    try {
      const txSignature = await wallet.signAndSend(built.transaction, mode);
      setSignature(txSignature);
    } catch (error) {
      setBuildError(error instanceof Error ? error.message : "Wallet transaction failed.");
    } finally {
      setSending(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close Blink preview"
        onClick={onClose}
        className="absolute inset-0 bg-[#09090B]/20 backdrop-blur-[1px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="blink-title"
        className="relative flex h-full w-full max-w-[440px] flex-col border-l border-hairline bg-surface"
      >
        <header className="flex items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
              Solana Action · Blink preview
            </p>
            <h2 id="blink-title" className="mt-0.5 text-[15px] font-medium tracking-tight text-ink">
              {metadata?.title ?? "Apsis Defensive Hedge"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline p-1.5 text-muted transition-colors hover:border-hairline-strong hover:text-ink"
            aria-label="Close"
          >
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {metaError ? (
            <ErrorState
              message={metaError}
              onRetry={() => {
                setMetaError(null);
                setReloadKey((key) => key + 1);
              }}
            />
          ) : !metadata ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-muted">{metadata.description}</p>
              <dl className="grid grid-cols-[84px_1fr] gap-x-3 gap-y-2 text-[11px]">
                <dt className="text-muted">Endpoint</dt>
                <dd className="tnum break-all text-ink">/api/actions/guard</dd>
                <dt className="text-muted">Label</dt>
                <dd className="text-ink">{metadata.label}</dd>
                <dt className="text-muted">Network</dt>
                <dd className="tnum text-ink">
                  {mode === "mainnet" ? "solana:mainnet" : "solana:devnet"}
                  {mode === "devnet" ? (
                    <span className="ml-2 rounded-full border border-drift/25 bg-drift-bg px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-drift">
                      Jupiter routes mainnet only
                    </span>
                  ) : null}
                </dd>
                <dt className="text-muted">Rule</dt>
                <dd>
                  <a
                    href="/actions.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-ink underline underline-offset-2"
                  >
                    /actions.json <Icon name="external" className="h-3 w-3" />
                  </a>
                </dd>
              </dl>
            </>
          )}

          <div className="space-y-2 border-t border-hairline pt-4">
            <label className="block">
              <span className="text-[9.5px] uppercase tracking-[0.12em] text-muted">
                Signing wallet (GET/POST <code className="tnum">account</code>)
              </span>
              <input
                type="text"
                value={wallet.address ?? account}
                onChange={(event) => setAccount(event.target.value)}
                readOnly={Boolean(wallet.address)}
                placeholder="Connect wallet or enter a public key"
                spellCheck={false}
                autoComplete="off"
                className="tnum mt-1 w-full rounded-md border border-hairline bg-surface px-2 py-1.5 text-[11px] text-ink outline-none transition-colors placeholder:text-[#A1A1AA] focus:border-ink"
              />
            </label>
              <Button variant="primary" onClick={() => void buildTransaction()} disabled={building}>
                {building ? <Spinner /> : <Icon name="bolt" className="h-3 w-3" />}
                Build hedge transaction
              </Button>
              {built ? (
                <Button variant="primary" onClick={() => void signAndExecute()} disabled={sending || !wallet.address}>
                  {sending ? <Spinner /> : <Icon name="wallet" className="h-3 w-3" />}
                  Sign &amp; Execute Guard
                </Button>
              ) : null}
              {signature ? (
                <a className="block break-all text-[10px] text-ink underline" href={`https://explorer.solana.com/tx/${signature}${mode === "devnet" ? "?cluster=devnet" : ""}`} target="_blank" rel="noopener noreferrer">
                  View confirmed transaction on Solana Explorer
                </a>
              ) : null}
            <p className="text-[10px] leading-relaxed text-muted">
              The backend reads your on-chain SOL balance, quotes the Jupiter swap API and returns an
              unsigned versioned transaction (max 5% of balance, capped at 0.1 SOL). It stays unsigned
              until you explicitly choose Sign &amp; Execute Guard and approve it in your wallet.
            </p>
          </div>

          {buildError ? <ErrorState message={buildError} compact /> : null}

          {built ? (
            <div className="space-y-2 rounded-lg border border-hairline bg-canvas p-3">
              <p className="text-[11px] font-medium text-ink">{built.message}</p>
              <p className="tnum break-all text-[10px] leading-relaxed text-muted">
                {built.transaction.slice(0, 96)}… ({built.transaction.length} chars base64)
              </p>
              <Button size="sm" variant="secondary" onClick={() => void copyTransaction()}>
                {copied ? "Copied" : "Copy base64 transaction"}
              </Button>
              <p className="text-[10px] text-muted">
                Decode with <code className="tnum">VersionedTransaction.deserialize</code> and sign
                client-side.
              </p>
            </div>
          ) : null}
        </div>

        <footer className="border-t border-hairline px-5 py-3">
          <p className="text-[10px] leading-relaxed text-muted">
            Blinks let any client execute this guard action from a shared link. Apsis never requests
            seed phrases or private keys.
          </p>
        </footer>
      </aside>
    </div>
  );
}
