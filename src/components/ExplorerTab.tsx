"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Search, ArrowUpDown, ExternalLink, ShieldCheck, Layers, Download } from "lucide-react";
import type { DynamicSubnetInfo } from "@/lib/subtensor";

interface ExplorerTabProps {
  subnets: DynamicSubnetInfo[];
  taoPriceUsd: number | null;
  rawByteLength: number;
  latencyMs: number;
  onInspectSubnet: (netuid: number) => void;
  onSimulateSubnet: (netuid: number) => void;
  network?: "mainnet" | "testnet";
}

type SortKey = "taoIn" | "spotPriceTao" | "subnetVolumeTao" | "alphaMarketCapTao" | "netuid";

export default function ExplorerTab({
  subnets,
  taoPriceUsd,
  rawByteLength,
  latencyMs,
  onInspectSubnet,
  onSimulateSubnet,
  network = "mainnet",
}: ExplorerTabProps) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("taoIn");
  const [sortAsc, setSortAsc] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const PAGE_SIZE = 50;

  const nonRoot = useMemo(() => subnets.filter((s) => s.netuid > 0), [subnets]);

  const stats = useMemo(() => {
    const totalTaoLocked = nonRoot.reduce((sum, s) => sum + s.taoIn, 0);
    const totalVolume = nonRoot.reduce((sum, s) => sum + s.subnetVolumeTao, 0);
    const activeWithIdentity = nonRoot.filter((s) => s.subnetIdentity !== null).length;
    const topPool = [...nonRoot].sort((a, b) => b.taoIn - a.taoIn)[0];
    return { totalTaoLocked, totalVolume, activeWithIdentity, topPool };
  }, [nonRoot]);

  const top15Chart = useMemo(() => {
    return [...nonRoot]
      .sort((a, b) => b.taoIn - a.taoIn)
      .slice(0, 15)
      .map((s) => ({
        label: `SN${s.netuid}`,
        name: s.subnetName,
        taoIn: Math.round(s.taoIn),
        spot: s.spotPriceTao,
        netuid: s.netuid,
      }));
  }, [nonRoot]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = subnets.filter((s) => {
      if (!q) return true;
      return (
        String(s.netuid).includes(q) ||
        `sn${s.netuid}`.includes(q) ||
        s.subnetName.toLowerCase().includes(q) ||
        s.tokenSymbol.toLowerCase().includes(q) ||
        s.ownerColdkey.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      const diff = (a[sortKey] as number) - (b[sortKey] as number);
      return sortAsc ? diff : -diff;
    });
  }, [subnets, query, sortKey, sortAsc]);

  const visibleRows = showAll || query.trim() ? filtered : filtered.slice(0, PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(key === "netuid");
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Live Decoded Subnets</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-white font-mono">{subnets.length}</span>
            <span className="text-xs text-emerald-400 font-mono">
              {stats.activeWithIdentity} with IdentityV3
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono">
            {rawByteLength.toLocaleString()} SCALE bytes · {latencyMs}ms
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Total TAO in dTAO Pools</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-cyan-300 font-mono">
              {Math.round(stats.totalTaoLocked).toLocaleString()} τ
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400 font-mono">
            {taoPriceUsd
              ? `≈ $${((stats.totalTaoLocked * taoPriceUsd) / 1e6).toFixed(2)}M USD`
              : "Direct on-chain reserve sum"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Cumulative Subnet Volume</div>
          <div className="mt-1.5 text-2xl font-semibold text-white font-mono">
            {(stats.totalVolume / 1e6).toFixed(2)}M τ
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono">
            Decoded from DynamicInfo.subnet_volume
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-4">
          <div className="text-xs uppercase tracking-wider text-slate-400">Deepest Liquidity Pool</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-xl font-semibold text-emerald-300 font-mono">
              {stats.topPool ? `SN${stats.topPool.netuid} · ${stats.topPool.subnetName}` : "—"}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400 font-mono">
            {stats.topPool
              ? `${Math.round(stats.topPool.taoIn).toLocaleString()} τ · spot ${stats.topPool.spotPriceTao.toFixed(4)} τ`
              : ""}
          </div>
        </div>
      </div>

      {/* Top 15 TAO Pool Depth Chart */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              Top 15 dTAO Subnets by TAO Reserve Depth
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any bar or table row to run a live 8-point Yuma Consensus & HyperparameterV2 security audit.
            </p>
          </div>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top15Chart} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                cursor={{ fill: "rgba(34, 211, 238, 0.08)" }}
                contentStyle={{
                  backgroundColor: "#0c101a",
                  borderColor: "#1e293b",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(value: number) => [`${value.toLocaleString()} TAO`, "TAO Pool"]}
                labelFormatter={(label, payload) => {
                  const row = payload?.[0]?.payload;
                  return row ? `${label} — ${row.name}` : label;
                }}
              />
              <Bar
                dataKey="taoIn"
                radius={[6, 6, 0, 0]}
                onClick={(d) => {
                  if (d?.netuid !== undefined) onInspectSubnet(d.netuid);
                }}
                className="cursor-pointer"
              >
                {top15Chart.map((entry, idx) => (
                  <Cell
                    key={entry.label}
                    fill={idx < 3 ? "#10b981" : idx < 8 ? "#06b6d4" : "#3b82f6"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filterable All-Subnets Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#111520] overflow-hidden">
        <div className="p-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by NetUID (e.g. SN64), subnet name, symbol, or SS58 coldkey..."
              className="w-full rounded-lg bg-[#0a0d14] border border-slate-800 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={"/api/subnets?network=" + network + "&format=csv"}
              download
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              title="Download all decoded subnets as CSV"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </a>
            <a
              href={"/api/subnets?network=" + network + "&format=json-download"}
              download
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              title="Download all decoded subnets as JSON"
            >
              <Download className="w-3.5 h-3.5" /> JSON
            </a>
            <span className="text-xs text-slate-400 font-mono">
              Showing {visibleRows.length} of {filtered.length} matching ({subnets.length} total)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0c1018] text-slate-400 border-b border-slate-800/80 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 cursor-pointer hover:text-white" onClick={() => toggleSort("netuid")}>
                  <span className="inline-flex items-center gap-1">NetUID <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="px-4 py-3">Subnet / Identity</th>
                <th className="px-4 py-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort("spotPriceTao")}>
                  <span className="inline-flex items-center gap-1">Spot / Moving (τ) <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="px-4 py-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort("taoIn")}>
                  <span className="inline-flex items-center gap-1">TAO Pool <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="px-4 py-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort("alphaMarketCapTao")}>
                  <span className="inline-flex items-center gap-1">Alpha MCap <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="px-4 py-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort("subnetVolumeTao")}>
                  <span className="inline-flex items-center gap-1">Volume (τ) <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="px-4 py-3">Epoch Progress</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {visibleRows.map((s) => {
                const priceDelta =
                  s.movingPrice > 0 ? ((s.spotPriceTao - s.movingPrice) / s.movingPrice) * 100 : 0;
                return (
                  <tr key={s.netuid} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-cyan-300">SN{s.netuid}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-100">{s.subnetName}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                          {s.tokenSymbol}
                        </span>
                        {s.subnetIdentity?.githubRepo && (
                          <a
                            href={
                              s.subnetIdentity.githubRepo.startsWith("http")
                                ? s.subnetIdentity.githubRepo
                                : `https://github.com/${s.subnetIdentity.githubRepo}`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="text-slate-500 hover:text-cyan-400"
                            title="Subnet GitHub"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {s.ownerColdkey.slice(0, 10)}…{s.ownerColdkey.slice(-6)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div className="text-slate-100">{s.spotPriceTao.toFixed(5)} τ</div>
                      <div
                        className={`text-[10px] ${
                          priceDelta >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        EMA {s.movingPrice.toFixed(5)} ({priceDelta >= 0 ? "+" : ""}
                        {priceDelta.toFixed(1)}%)
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <div className="text-slate-100">{Math.round(s.taoIn).toLocaleString()} τ</div>
                      {taoPriceUsd && (
                        <div className="text-[10px] text-slate-500">
                          ${Math.round(s.taoIn * taoPriceUsd).toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      {Math.round(s.alphaMarketCapTao).toLocaleString()} τ
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      {Math.round(s.subnetVolumeTao).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="w-24">
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono mb-1">
                          <span>{s.blocksSinceLastStep}/{s.tempo}</span>
                          <span>{s.epochProgressPct.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${Math.min(100, s.epochProgressPct)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onInspectSubnet(s.netuid)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 border border-cyan-500/30 font-medium transition-colors"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          Audit
                        </button>
                        {s.netuid > 0 && (
                          <button
                            onClick={() => onSimulateSubnet(s.netuid)}
                            className="px-2 py-1 rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors"
                          >
                            Sim
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!query.trim() && filtered.length > PAGE_SIZE && (
          <div className="p-3 border-t border-slate-800/80 text-center">
            <button
              onClick={() => setShowAll((v) => !v)}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
            >
              {showAll ? "Show top " + PAGE_SIZE + " only" : "Show all " + filtered.length + " subnets"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
