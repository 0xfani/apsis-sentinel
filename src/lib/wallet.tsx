"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";

export type WalletProviderName = "Phantom" | "Solflare";

type NativeWalletProvider = {
  publicKey?: { toBase58(): string } | null;
  isConnected?: boolean;
  connect(): Promise<{ publicKey?: { toBase58(): string } } | void>;
  disconnect(): Promise<void>;
  signAndSendTransaction(
    transaction: VersionedTransaction,
    options?: { preflightCommitment?: "confirmed" },
  ): Promise<string | { signature: string }>;
  on?(event: "accountChanged", callback: (key: { toBase58(): string } | null) => void): void;
  off?(event: "accountChanged", callback: (key: { toBase58(): string } | null) => void): void;
};

declare global {
  interface Window {
    phantom?: { solana?: NativeWalletProvider };
    solflare?: NativeWalletProvider;
  }
}

interface WalletContextValue {
  address: string | null;
  providerName: WalletProviderName | null;
  balanceSol: number | null;
  error: string | null;
  connect: (name: WalletProviderName) => Promise<void>;
  disconnect: () => Promise<void>;
  refreshBalance: (network?: "mainnet" | "devnet") => Promise<void>;
  signAndSend: (encodedTransaction: string, network: "mainnet" | "devnet") => Promise<string>;
}

const WalletContext = createContext<WalletContextValue | null>(null);
const RPC: Record<"mainnet" | "devnet", string> = {
  mainnet: "https://api.mainnet-beta.solana.com",
  devnet: "https://api.devnet.solana.com",
};

function getProvider(name: WalletProviderName): NativeWalletProvider {
  const provider = name === "Phantom" ? window.phantom?.solana : window.solflare;
  if (!provider) throw new Error(`${name} wallet extension was not found.`);
  return provider;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [providerName, setProviderName] = useState<WalletProviderName | null>(null);
  const [balanceSol, setBalanceSol] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshBalance = useCallback(async (network: "mainnet" | "devnet" = "mainnet") => {
    if (!address) return;
    try {
      const connection = new Connection(RPC[network], "confirmed");
      const balance = Number(await connection.getBalance(new PublicKey(address)));
      setBalanceSol(balance / 1_000_000_000);
      setError(null);
    } catch (cause) {
      setBalanceSol(null);
      setError(cause instanceof Error ? `Balance unavailable: ${cause.message}` : "Balance unavailable.");
    }
  }, [address]);

  const connect = useCallback(async (name: WalletProviderName) => {
    try {
      setError(null);
      const provider = getProvider(name);
      const result = await provider.connect();
      const key = result?.publicKey ?? provider.publicKey;
      if (!key) throw new Error("Wallet connected without returning a public key.");
      setAddress(key.toBase58());
      setProviderName(name);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Wallet connection failed.");
    }
  }, []);

  const disconnect = useCallback(async () => {
    if (providerName) {
      try {
        await getProvider(providerName).disconnect();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Wallet disconnect failed.");
      }
    }
    setAddress(null);
    setProviderName(null);
    setBalanceSol(null);
  }, [providerName]);

  const signAndSend = useCallback(async (encodedTransaction: string, network: "mainnet" | "devnet") => {
    if (!address || !providerName) throw new Error("Connect a wallet before signing.");
    const provider = getProvider(providerName);
    if (!provider.signAndSendTransaction) throw new Error(`${providerName} does not support signAndSendTransaction.`);
    const binary = Uint8Array.from(atob(encodedTransaction), (char) => char.charCodeAt(0));
    const transaction = VersionedTransaction.deserialize(binary);
    const result = await provider.signAndSendTransaction(transaction, { preflightCommitment: "confirmed" });
    const signature = typeof result === "string" ? result : result.signature;
    if (!signature) throw new Error("Wallet returned no transaction signature.");
    void refreshBalance(network);
    return signature;
  }, [address, providerName, refreshBalance]);

  useEffect(() => {
    if (!address) return;
    const ownerAddress = address;
    let cancelled = false;
    async function loadBalance() {
      try {
        const connection = new Connection(RPC.mainnet, "confirmed");
        const balance = Number(await connection.getBalance(new PublicKey(ownerAddress)));
        if (!cancelled) {
          setBalanceSol(balance / 1_000_000_000);
          setError(null);
        }
      } catch (cause) {
        if (!cancelled) {
          setBalanceSol(null);
          setError(cause instanceof Error ? `Balance unavailable: ${cause.message}` : "Balance unavailable.");
        }
      }
    }
    void loadBalance();
    return () => { cancelled = true; };
  }, [address]);

  const value = useMemo(() => ({
    address,
    providerName,
    balanceSol,
    error,
    connect,
    disconnect,
    refreshBalance,
    signAndSend,
  }), [address, providerName, balanceSol, error, connect, disconnect, refreshBalance, signAndSend]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWallet must be used within WalletProvider.");
  return context;
}
