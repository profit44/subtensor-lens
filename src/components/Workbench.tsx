"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Cpu,
  ShieldCheck,
  ArrowLeftRight,
  Terminal,
  RefreshCw,
  Github,
  ListChecks,
} from "lucide-react";
import type { ChainHealth, DynamicSubnetInfo, NetworkId } from "@/lib/subtensor";
import ExplorerTab from "./ExplorerTab";
import InspectorTab from "./InspectorTab";
import SimulatorTab from "./SimulatorTab";
import PlaygroundTab from "./PlaygroundTab";
import LeaderboardTab from "./LeaderboardTab";

type TabId = "explorer" | "leaderboard" | "inspector" | "simulator" | "playground";
const TAB_IDS: TabId[] = ["explorer", "leaderboard", "inspector", "simulator", "playground"];

export default function Workbench() {
  const [network, setNetwork] = useState<NetworkId>("mainnet");
  const [tab, setTab] = useState<TabId>("explorer");
  const [selectedNetuid, setSelectedNetuid] = useState<number>(64);

  const [health, setHealth] = useState<ChainHealth | null>(null);
  const [subnets, setSubnets] = useState<DynamicSubnetInfo[]>([]);
  const [rawByteLength, setRawByteLength] = useState(0);
  const [subnetsLatencyMs, setSubnetsLatencyMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = React.useRef(0);
  const [urlReady, setUrlReady] = useState(false);

  // Deep-linkable state: ?network=testnet&tab=leaderboard&netuid=64
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const n = sp.get("network");
    const t = sp.get("tab");
    const id = parseInt(sp.get("netuid") ?? "", 10);
    if (n === "testnet" || n === "mainnet") setNetwork(n);
    if (t && (TAB_IDS as string[]).includes(t)) setTab(t as TabId);
    if (!Number.isNaN(id) && id >= 0 && id <= 65535) setSelectedNetuid(id);
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const sp = new URLSearchParams();
    if (network !== "mainnet") sp.set("network", network);
    if (tab !== "explorer") sp.set("tab", tab);
    if (selectedNetuid !== 64) sp.set("netuid", String(selectedNetuid));
    const qs = sp.toString();
    window.history.replaceState(null, "", qs ? window.location.pathname + "?" + qs : window.location.pathname);
  }, [network, tab, selectedNetuid, urlReady]);

  const fetchAll = useCallback(async (targetNet: NetworkId) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const [hRes, sRes] = await Promise.all([
        fetch(`/api/health?network=${targetNet}`),
        fetch(`/api/subnets?network=${targetNet}`),
      ]);
      const hJson = await hRes.json();
      const sJson = await sRes.json();
      if (seq !== requestSeq.current) return; // a newer network request superseded this one
      if (!hRes.ok) throw new Error(hJson.error || "Health RPC failed");
      if (!sRes.ok) throw new Error(sJson.error || "Subnets RPC failed");

      setHealth(hJson);
      setSubnets(sJson.subnets || []);
      setRawByteLength(sJson.rawByteLength || 0);
      setSubnetsLatencyMs(sJson.latencyMs || 0);

      const available: DynamicSubnetInfo[] = sJson.subnets || [];
      if (available.length > 0 && !available.some((x) => x.netuid === selectedNetuid)) {
        const top = [...available].filter((x) => x.netuid > 0).sort((a, b) => b.taoIn - a.taoIn)[0];
        setSelectedNetuid(top?.netuid ?? available[0].netuid);
      }
    } catch (e) {
      if (seq !== requestSeq.current) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [selectedNetuid]);

  useEffect(() => {
    fetchAll(network);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network]);

  const handleInspect = (netuid: number) => {
    setSelectedNetuid(netuid);
    setTab("inspector");
  };

  const handleSimulate = (netuid: number) => {
    setSelectedNetuid(netuid);
    setTab("simulator");
  };

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#090b10]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-emerald-500 flex items-center justify-center text-slate-950 font-bold font-mono text-sm shadow-lg shadow-cyan-500/20">
              τL
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">SubtensorLens</h1>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                  ZERO-DEP SCALE SDK
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Bittensor Finney &amp; Testnet Developer Diagnostics, Auditor &amp; dTAO Simulator
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-lg bg-[#111520] border border-slate-800 p-0.5 text-xs font-mono">
              <button
                onClick={() => setNetwork("mainnet")}
                className={`px-3 py-1 rounded-md transition-colors ${
                  network === "mainnet"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Finney Mainnet
              </button>
              <button
                onClick={() => setNetwork("testnet")}
                className={`px-3 py-1 rounded-md transition-colors ${
                  network === "testnet"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Testnet
              </button>
            </div>

            <button
              onClick={() => fetchAll(network)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111520] hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Sync
            </button>

            <a
              href="https://github.com/profit44/subtensor-lens"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111520] hover:bg-slate-800 border border-slate-800 text-xs text-slate-200"
            >
              <Github className="w-3.5 h-3.5" />
              GitHub
            </a>
          </div>
        </div>

        {health && (
          <div className="border-t border-slate-800/70 bg-[#0d111a]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-[11px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {health.chainName} ({health.network})
              </span>
              <span>
                Block <strong className="text-slate-200">#{health.blockNumber.toLocaleString()}</strong>
              </span>
              <span>
                Runtime <strong className="text-slate-200">{health.specName} v{health.specVersion}</strong>
              </span>
              <span>
                Subnet Lock Cost <strong className="text-cyan-300">{health.lockCostTao.toFixed(2)} τ</strong>
                {health.taoPriceUsd ? ` ($${Math.round(health.lockCostTao * health.taoPriceUsd).toLocaleString()})` : ""}
              </span>
              {health.taoPriceUsd && (
                <span>
                  TAO <strong className="text-white">${health.taoPriceUsd.toFixed(2)}</strong>{" "}
                  {health.tao24hChangePct !== null && (
                    <span className={health.tao24hChangePct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                      ({health.tao24hChangePct >= 0 ? "+" : ""}
                      {health.tao24hChangePct.toFixed(2)}%)
                    </span>
                  )}
                </span>
              )}
              <span className="ml-auto text-slate-500">RPC {health.rpcLatencyMs}ms</span>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <nav className="flex flex-wrap gap-2 border-b border-slate-800/80 pb-3">
          {[
            { id: "explorer", label: "dTAO Subnet Explorer", icon: Activity },
            { id: "leaderboard", label: "Fleet Audit Leaderboard", icon: ListChecks },
            { id: "inspector", label: "Hyperparams & Security Auditor", icon: ShieldCheck },
            { id: "simulator", label: "dTAO AMM Slippage Simulator", icon: ArrowLeftRight },
            { id: "playground", label: "RPC & SCALE Playground", icon: Terminal },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as TabId)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/40"
                    : "bg-[#111520] text-slate-400 border border-slate-800/80 hover:text-white hover:border-slate-700"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <strong>Live RPC Error:</strong> {error}
          </div>
        )}

        {loading && subnets.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#111520] p-16 text-center space-y-3">
            <Cpu className="w-8 h-8 text-cyan-400 animate-pulse mx-auto" />
            <div className="text-sm text-slate-200 font-medium">
              Connecting to Bittensor {network} Subtensor JSON-RPC...
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Decoding live DynamicInfo &amp; Substrate SCALE payloads directly on-chain
            </div>
          </div>
        ) : (
          <>
            {tab === "explorer" && (
              <ExplorerTab
                subnets={subnets}
                taoPriceUsd={health?.taoPriceUsd ?? null}
                rawByteLength={rawByteLength}
                latencyMs={subnetsLatencyMs}
                onInspectSubnet={handleInspect}
                onSimulateSubnet={handleSimulate}
                network={network}
              />
            )}
            {tab === "leaderboard" && (
              <LeaderboardTab network={network} onInspectSubnet={handleInspect} />
            )}
            {tab === "inspector" && (
              <InspectorTab
                network={network}
                subnets={subnets}
                selectedNetuid={selectedNetuid}
                onSelectNetuid={setSelectedNetuid}
              />
            )}
            {tab === "simulator" && (
              <SimulatorTab
                subnets={subnets}
                taoPriceUsd={health?.taoPriceUsd ?? null}
                selectedNetuid={selectedNetuid}
                onSelectNetuid={setSelectedNetuid}
              />
            )}
            {tab === "playground" && <PlaygroundTab network={network} />}
          </>
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        SubtensorLens — Built for the 2026 Bittensor Global Hackathon (Track 2: Developer Tools &amp; Infrastructure) · 100% Live Subtensor On-Chain Data
      </footer>
    </div>
  );
}
