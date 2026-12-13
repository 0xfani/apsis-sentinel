import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/lib/wallet";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Apsis — Autonomous LP Range Sentinel",
  description:
    "Orbital range and volatility sentinel for Solana concentrated liquidity. Live CoinGecko Analyst pool data, deterministic volatility bands, and 1-click Solana Blinks for defensive rebalancing.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-canvas text-ink"><WalletProvider>{children}</WalletProvider></body>
    </html>
  );
}
