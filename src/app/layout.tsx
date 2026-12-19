import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SubtensorLens — Bittensor Zero-Dependency SCALE Decoder, Auditor & dTAO Workbench",
  description:
    "Live Bittensor Finney Mainnet & Testnet developer tooling: zero-dependency TypeScript Subtensor RPC & SCALE decoder, 8-point Yuma Consensus hyperparameter security auditor, and dTAO AMM slippage simulator.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090b10] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
