"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, ListChecks, RefreshCw, Search, ShieldAlert } from "lucide-react";
import type { AuditLeaderboardRow, NetworkId } from "@/lib/subtensor";

interface LeaderboardTabProps {
  network: NetworkId;
  onInspectSubnet: (netuid: number) => void;
}

interface AuditsResponse {
  network: NetworkId;
  subnetCount: number;
  auditedCount: number;
  unavailableCount: number;
  summary: {
    averageScore: number | null;
    gradeDistribution: Record<string, number>;
    commitRevealDisabled: number;
  };
  rpcBatchCalls: number;
  latencyMs: number;
  rows: AuditLeaderboardRow[];
  fetchedAt: string;
}

type SortKey = "risk" | "scoreDesc" | "netuid" | "tao";

const GRADE_STYLES: Record<string, string> = {
  A: "text-emerald-300 border-emerald-500/40 bg-emerald-500/10",
  B: "text-lime-300 border-lime-500/40 bg-lime-500/10",
  C: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  D: "text-orange-300 border-orange-500/40 bg-orange-500/10",
  F: "text-rose-300 border-rose-500/40 bg-rose-500/10",
};

export default function LeaderboardTab({ network, onInspectSubnet }: LeaderboardTabProps) {
  const [data, setData] = useState<AuditsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("risk");
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch("/api/audits?network=" + network + "&includeRoot=true")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Fleet audit failed");
        if (!cancelled) setData(json);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [network, reloadKey]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = (data?.rows ?? []).filter((r) => {
      if (onlyFlagged && r.criticalCount === 0 && r.warnCount === 0) return false;
      if (!q) return true;
      return String(r.netuid).includes(q) || ("sn" + r.netuid).includes(q) || r.subnetName.toLowerCase().includes(q);
    });
    list = [...list].sort((a, b) => {
      if (sort === "netuid") return a.netuid - b.netuid;
      if (sort === "tao") return b.taoIn - a.taoIn;
      const sa = a.score < 0 ? 101 : a.score;
      const sb = b.score < 0 ? 101 : b.score;
      if (sort === "scoreDesc") return sb - sa || b.taoIn - a.taoIn;
      return sa - sb || b.taoIn - a.taoIn;
    });
    return list;
  }, [data, query, sort, onlyFlagged]);

  const grades = ["A", "B", "C", "D", "F"];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-cyan-400" />
              Fleet-Wide 8-Point Subnet Audit Leaderboard
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Runs the same 8-point Yuma &amp; dTAO auditor across every live {network} subnet in one pass, using
              chunked JSON-RPC batches (max 50 calls per batch) of <code className="text-cyan-300">subnetInfo_getSubnetHyperparamsV2</code>.
              Click any row to open its full single-subnet audit.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={"/api/audits?network=" + network + "&format=csv&includeRoot=true"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </a>
            <button
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={"w-3.5 h-3.5 " + (loading ? "animate-spin" : "")} /> Re-run
            </button>
          </div>
        </div>

        {data && (
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-lg bg-[#0a0d14] border border-slate-800 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Audited Subnets</div>
              <div className="text-xl font-mono text-white mt-1">
                {data.auditedCount}
                <span className="text-xs text-slate-500"> / {data.subnetCount}</span>
              </div>
            </div>
            <div className="rounded-lg bg-[#0a0d14] border border-slate-800 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Average Score</div>
              <div className="text-xl font-mono text-cyan-300 mt-1">
                {data.summary.averageScore ?? "—"}
                <span className="text-xs text-slate-500">/100</span>
              </div>
            </div>
            <div className="rounded-lg bg-[#0a0d14] border border-slate-800 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Grade Distribution</div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {grades.map((g) => (
                  <span key={g} className={"px-1.5 py-0.5 rounded border text-[11px] font-mono " + (GRADE_STYLES[g] ?? "")}>
                    {g}:{data.summary.gradeDistribution[g] ?? 0}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-lg bg-[#0a0d14] border border-slate-800 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" /> Commit-Reveal Disabled
              </div>
              <div className="text-xl font-mono text-rose-300 mt-1">{data.summary.commitRevealDisabled}</div>
            </div>
          </div>
        )}
        {data && (
          <div className="mt-2 text-[11px] font-mono text-slate-500">
            {data.rpcBatchCalls} RPC requests · {data.latencyMs}ms · fetched {new Date(data.fetchedAt).toISOString().slice(11, 19)} UTC
            {data.unavailableCount > 0 ? " · " + data.unavailableCount + " hyperparams unavailable" : ""}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-800/90 bg-[#111520] overflow-hidden">
        <div className="p-4 border-b border-slate-800/80 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by NetUID or subnet name..."
              aria-label="Filter audited subnets"
              className="w-full rounded-lg bg-[#0a0d14] border border-slate-800 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Sort audited subnets"
            className="rounded-lg bg-[#0a0d14] border border-slate-700 px-3 py-2 text-xs text-white font-mono"
          >
            <option value="risk">Lowest score first</option>
            <option value="scoreDesc">Highest score first</option>
            <option value="netuid">NetUID</option>
            <option value="tao">TAO pool depth</option>
          </select>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} />
            Only warn/critical
          </label>
          <span className="text-xs text-slate-400 font-mono ml-auto">{rows.length} shown</span>
        </div>

        {error ? (
          <div className="p-8 text-center text-sm text-rose-300">{error}</div>
        ) : loading && !data ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Batch-auditing every live {network} subnet...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0c1018] text-slate-400 border-b border-slate-800/80 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">NetUID</th>
                  <th className="px-4 py-3">Subnet</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3 text-center">Grade</th>
                  <th className="px-4 py-3 text-center">Crit / Warn</th>
                  <th className="px-4 py-3">Commit-Reveal</th>
                  <th className="px-4 py-3">Yuma</th>
                  <th className="px-4 py-3 text-right">TAO Pool</th>
                  <th className="px-4 py-3">Flagged Checks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {rows.map((r) => (
                  <tr
                    key={r.netuid}
                    onClick={() => onInspectSubnet(r.netuid)}
                    className="hover:bg-slate-800/30 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-mono font-semibold text-cyan-300">SN{r.netuid}</td>
                    <td className="px-4 py-2.5 text-slate-100">{r.subnetName}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-100">{r.score < 0 ? "—" : r.score}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className={"inline-block min-w-[28px] px-1.5 py-0.5 rounded border font-mono " + (GRADE_STYLES[r.grade] ?? "text-slate-400 border-slate-700")}>
                        {r.grade}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono">
                      <span className={r.criticalCount ? "text-rose-400" : "text-slate-500"}>{r.criticalCount}</span>
                      <span className="text-slate-600"> / </span>
                      <span className={r.warnCount ? "text-amber-300" : "text-slate-500"}>{r.warnCount}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      {r.commitRevealWeightsEnabled === null ? (
                        <span className="text-slate-500">—</span>
                      ) : r.commitRevealWeightsEnabled ? (
                        <span className="text-emerald-400">on</span>
                      ) : (
                        <span className="text-rose-400">off</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-300">{r.yumaVersion === null ? "—" : "v" + r.yumaVersion}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300">{Math.round(r.taoIn).toLocaleString()} τ</td>
                    <td className="px-4 py-2.5 text-slate-400">{r.flaggedChecks.length ? r.flaggedChecks.join(" · ") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
