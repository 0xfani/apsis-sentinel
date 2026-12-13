"use client";

import { useState } from "react";
import { shortAddress } from "@/lib/format";
import { useWallet, type WalletProviderName } from "@/lib/wallet";

export default function WalletControl() {
  const wallet = useWallet();
  const [choosing, setChoosing] = useState(false);

  if (wallet.address) {
    return (
      <div className="flex items-center gap-2">
        <span className="tnum rounded-md border border-hairline bg-canvas px-2 py-1 text-[10px] text-ink" title={wallet.address}>
          {shortAddress(wallet.address, 5, 5)} · {wallet.balanceSol === null ? "…" : `${wallet.balanceSol.toFixed(3)} SOL`}
        </span>
        <button type="button" onClick={() => void wallet.disconnect()} className="rounded-md border border-hairline px-2 py-1 text-[10px] uppercase tracking-[0.08em] text-muted hover:text-ink">
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setChoosing((open) => !open)} className="rounded-md border border-ink bg-ink px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-white hover:bg-[#27272A]">
        Connect Wallet
      </button>
      {choosing ? (
        <div className="absolute right-0 top-full z-20 mt-1 min-w-36 rounded-lg border border-hairline bg-surface p-1 shadow-lg">
          {(["Phantom", "Solflare"] as const).map((name: WalletProviderName) => (
            <button key={name} type="button" onClick={() => { setChoosing(false); void wallet.connect(name); }} className="block w-full rounded-md px-3 py-2 text-left text-[11px] text-ink hover:bg-canvas">
              {name}
            </button>
          ))}
        </div>
      ) : null}
      {wallet.error ? <p role="alert" className="absolute right-0 top-full z-20 mt-1 w-64 rounded-md border border-out/25 bg-out-bg p-2 text-[10px] text-out">{wallet.error}</p> : null}
    </div>
  );
}
