"use client";

import { useState } from "react";
import { useWallet } from "@/lib/wallet";
import { Button } from "./ui";
import type { AutoDelegatePolicy } from "@/lib/policy";

type TokenKind = "usdc" | "wsol";
const TOKEN_CONFIG: Record<TokenKind, { label: string; mint: string; decimals: number }> = {
  usdc: { label: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 },
  wsol: { label: "wSOL", mint: "So11111111111111111111111111111111111111112", decimals: 9 },
};

function toBaseUnits(value: string, decimals: number): string {
  if (!/^\d+(?:\.\d+)?$/.test(value)) throw new Error("Enter a positive token amount.");
  const [whole = "0", fraction = ""] = value.split(".");
  if (fraction.length > decimals) throw new Error(`This token supports at most ${decimals} decimal places.`);
  return (BigInt(whole) * BigInt(10) ** BigInt(decimals) + BigInt((fraction + "0".repeat(decimals)).slice(0, decimals) || "0")).toString();
}

export default function AutoDelegatePolicyPanel({
  policy,
  onChange,
  network,
}: {
  policy: AutoDelegatePolicy;
  onChange: (policy: AutoDelegatePolicy) => void;
  network: "mainnet" | "devnet";
}) {
  const wallet = useWallet();
  const [tokenAccount, setTokenAccount] = useState("");
  const [token, setToken] = useState<TokenKind>("usdc");
  const [approvalAmount, setApprovalAmount] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const delegate = process.env.NEXT_PUBLIC_APSIS_DELEGATE_PUBKEY;

  async function updateDelegate(action: "approve" | "revoke") {
    if (!wallet.address) return setMessage("Connect a wallet first.");
    setWorking(true);
    setMessage("");
    try {
      const selected = TOKEN_CONFIG[token];
      const amountBaseUnits = action === "approve" ? toBaseUnits(approvalAmount, selected.decimals) : undefined;
      const response = await fetch("/api/actions/delegate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: wallet.address, tokenAccount: tokenAccount.trim(), mint: selected.mint, action, amountBaseUnits, network }),
      });
      const body = await response.json() as { transaction?: string; error?: string };
      if (!response.ok || !body.transaction) throw new Error(body.error ?? `Could not prepare instruction (${response.status}).`);
      const signature = await wallet.signAndSend(body.transaction, network);
      setMessage(`${action === "approve" ? "Approval" : "Revocation"} confirmed: ${signature}`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Delegate instruction failed.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-hairline bg-surface p-4">
      <div>
        <h3 className="text-[12px] font-medium text-ink">Auto-Delegate Policy Guardrails</h3>
        <p className="mt-1 text-[10px] leading-relaxed text-muted">Policy is saved in this browser. Mainnet auto-execution remains disabled; Devnet mode only reports a local simulation and never submits a swap.</p>
      </div>
      <label className="flex items-center gap-2 text-[11px] text-ink">
        <input type="checkbox" checked={policy.autoDelegate} onChange={(event) => onChange({ ...policy, autoDelegate: event.target.checked })} />
        Auto-Delegate Active (simulation/manual signing only)
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[9.5px] uppercase tracking-[0.1em] text-muted">Max Trade Cap
          <input type="number" min="0.000001" step="any" value={policy.maxTradeCap} onChange={(event) => onChange({ ...policy, maxTradeCap: Number(event.target.value) })} className="tnum mt-1 w-full rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[11px] text-ink" />
        </label>
        <label className="block text-[9.5px] uppercase tracking-[0.1em] text-muted">Cooldown Window (minutes)
          <input type="number" min="1" max="1440" step="1" value={policy.cooldownMinutes} onChange={(event) => onChange({ ...policy, cooldownMinutes: Number(event.target.value) })} className="tnum mt-1 w-full rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[11px] text-ink" />
        </label>
      </div>
      <label className="flex items-center gap-2 text-[10px] text-muted">
        <input type="checkbox" checked={policy.strictPoolTokenWhitelist} onChange={(event) => onChange({ ...policy, strictPoolTokenWhitelist: event.target.checked })} />
        Strict pool token whitelist (only monitored base/quote mints)
      </label>
      <div className="space-y-2 border-t border-hairline pt-3">
        <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">SPL Token delegate allowance — wallet signature required</p>
        <p className="break-all text-[10px] text-muted">Delegate: <span className="tnum text-ink">{delegate ?? "Not configured (set NEXT_PUBLIC_APSIS_DELEGATE_PUBKEY)"}</span></p>
        <label className="block text-[9px] uppercase tracking-[0.1em] text-muted">Token account address
          <input value={tokenAccount} onChange={(event) => setTokenAccount(event.target.value)} placeholder="Owner's USDC or wSOL token account" className="tnum mt-1 w-full rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[10px] text-ink" />
        </label>
        <div className="grid gap-2 sm:grid-cols-3">
          <select value={token} onChange={(event) => setToken(event.target.value as TokenKind)} className="rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[10px] text-ink"><option value="usdc">USDC</option><option value="wsol">wSOL</option></select>
          <input value={approvalAmount} onChange={(event) => setApprovalAmount(event.target.value)} placeholder="Allowance amount" className="rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[10px] text-ink" />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void updateDelegate("approve")} disabled={working || !delegate || !wallet.address}>{working ? "Working…" : "Approve"}</Button>
            <Button size="sm" onClick={() => void updateDelegate("revoke")} disabled={working || !wallet.address}>Revoke</Button>
          </div>
        </div>
        {message ? <p role="status" className="break-all text-[10px] text-muted">{message}</p> : null}
        {message.includes("confirmed:") ? <a className="text-[10px] text-ink underline" target="_blank" rel="noopener noreferrer" href={`https://explorer.solana.com/tx/${message.split("confirmed: ")[1]}${network === "devnet" ? "?cluster=devnet" : ""}`}>View approval transaction</a> : null}
      </div>
    </section>
  );
}
