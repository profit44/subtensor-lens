"use client";

import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  Info,
  RefreshCw,
  Code2,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import type {
  DynamicSubnetInfo,
  NetworkId,
  SecurityAuditReport,
  SubnetHyperparamsV2,
} from "@/lib/subtensor";

interface InspectorTabProps {
  network: NetworkId;
  subnets: DynamicSubnetInfo[];
  selectedNetuid: number;
  onSelectNetuid: (netuid: number) => void;
}

interface SubnetDetailPayload {
  network: NetworkId;
  netuid: number;
  dynamicInfo: DynamicSubnetInfo | null;
  hyperparams: SubnetHyperparamsV2 | null;
  audit: SecurityAuditReport | null;
  telemetry: {
    dynamicLatencyMs: number;
    hyperparamsLatencyMs: number;
    dynamicRawBytes: number;
    hyperparamsRawBytes: number;
    dynamicRawHex: string;
    hyperparamsRawHex: string;
  };
  fetchedAt: string;
}

export default function InspectorTab({
  network,
  subnets,
  selectedNetuid,
  onSelectNetuid,
}: InspectorTabProps) {
  const [data, setData] = useState<SubnetDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRawScale, setShowRawScale] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadSubnet = async (netuid: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/subnet/${netuid}?network=${network}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to inspect subnet");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubnet(selectedNetuid);
  }, [selectedNetuid, network]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const gradeColor = (grade?: string) => {
    if (grade === "A") return "text-emerald-300 border-emerald-500/40 bg-emerald-500/10";
    if (grade === "B") return "text-cyan-300 border-cyan-500/40 bg-cyan-500/10";
    if (grade === "C") return "text-amber-300 border-amber-500/40 bg-amber-500/10";
    return "text-rose-300 border-rose-500/40 bg-rose-500/10";
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs uppercase tracking-wider text-slate-400">Target Subnet</label>
          <select
            value={selectedNetuid}
            onChange={(e) => onSelectNetuid(parseInt(e.target.value, 10))}
            className="rounded-lg bg-[#0a0d14] border border-slate-700 px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-cyan-500"
          >
            {subnets.map((s) => (
              <option key={s.netuid} value={s.netuid}>
                SN{s.netuid} — {s.subnetName} ({s.tokenSymbol})
              </option>
            ))}
          </select>
          <button
            onClick={() => loadSubnet(selectedNetuid)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Re-Audit Live
          </button>
        </div>
        {data && (
          <div className="text-xs text-slate-400 font-mono">
            SCALE decoded: {data.telemetry.dynamicRawBytes}B + {data.telemetry.hyperparamsRawBytes}B ·{" "}
            {Math.max(data.telemetry.dynamicLatencyMs, data.telemetry.hyperparamsLatencyMs)}ms
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="rounded-xl border border-slate-800 bg-[#111520] p-12 text-center text-slate-400 text-sm">
          Decoding live SCALE payloads for SN{selectedNetuid} from Bittensor {network}...
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 rounded-xl border border-slate-800/90 bg-[#111520] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-xs font-semibold">
                      SN{data.netuid}
                    </span>
                    <h2 className="text-lg font-semibold text-white">
                      {data.dynamicInfo?.subnetName ?? `Subnet ${data.netuid}`}
                    </h2>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-xs">
                      {data.dynamicInfo?.tokenSymbol}
                    </span>
                  </div>
                  {data.dynamicInfo?.subnetIdentity?.description && (
                    <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                      {data.dynamicInfo.subnetIdentity.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {data.dynamicInfo?.subnetIdentity?.subnetUrl && (
                    <a
                      href={
                        data.dynamicInfo.subnetIdentity.subnetUrl.startsWith("http")
                          ? data.dynamicInfo.subnetIdentity.subnetUrl
                          : `https://${data.dynamicInfo.subnetIdentity.subnetUrl}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                    >
                      Website <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {data.dynamicInfo?.subnetIdentity?.githubRepo && (
                    <a
                      href={
                        data.dynamicInfo.subnetIdentity.githubRepo.startsWith("http")
                          ? data.dynamicInfo.subnetIdentity.githubRepo
                          : `https://github.com/${data.dynamicInfo.subnetIdentity.githubRepo}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                    >
                      GitHub <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {data.dynamicInfo && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs">
                  <div className="rounded-lg bg-[#0b0e16] p-3 border border-slate-800/70">
                    <div className="text-slate-500 mb-1">Owner Coldkey (SS58 Prefix 42)</div>
                    <div className="flex items-center justify-between gap-2 font-mono text-slate-200 break-all">
                      <span>{data.dynamicInfo.ownerColdkey}</span>
                      <button
                        onClick={() => copyText("coldkey", data.dynamicInfo!.ownerColdkey)}
                        className="text-slate-400 hover:text-white shrink-0"
                      >
                        {copiedKey === "coldkey" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0b0e16] p-3 border border-slate-800/70">
                    <div className="text-slate-500 mb-1">Owner Hotkey (SS58 Prefix 42)</div>
                    <div className="flex items-center justify-between gap-2 font-mono text-slate-200 break-all">
                      <span>{data.dynamicInfo.ownerHotkey}</span>
                      <button
                        onClick={() => copyText("hotkey", data.dynamicInfo!.ownerHotkey)}
                        className="text-slate-400 hover:text-white shrink-0"
                      >
                        {copiedKey === "hotkey" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {data.audit && (
              <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-slate-400">
                      Yuma &amp; dTAO Audit Score
                    </div>
                    <div className="mt-1 text-3xl font-bold text-white font-mono">
                      {data.audit.score}
                      <span className="text-base text-slate-500">/100</span>
                    </div>
                  </div>
                  <div
                    className={`w-14 h-14 rounded-xl border flex items-center justify-center text-2xl font-bold font-mono ${gradeColor(
                      data.audit.grade
                    )}`}
                  >
                    {data.audit.grade}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-800/80 text-center font-mono text-xs">
                  <div className="rounded-lg bg-emerald-500/10 py-2 text-emerald-300">
                    {data.audit.passCount} Pass
                  </div>
                  <div className="rounded-lg bg-amber-500/10 py-2 text-amber-300">
                    {data.audit.warnCount} Warn
                  </div>
                  <div className="rounded-lg bg-rose-500/10 py-2 text-rose-300">
                    {data.audit.criticalCount} Crit
                  </div>
                </div>
              </div>
            )}
          </div>

          {data.audit && (
            <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                8-Point Hyperparameter Security &amp; Incentive Diagnostics
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.audit.checks.map((c) => {
                  const Icon =
                    c.severity === "pass"
                      ? ShieldCheck
                      : c.severity === "critical"
                      ? XCircle
                      : c.severity === "warn"
                      ? AlertTriangle
                      : Info;
                  const tone =
                    c.severity === "pass"
                      ? "border-emerald-500/25 bg-emerald-500/5"
                      : c.severity === "critical"
                      ? "border-rose-500/35 bg-rose-500/10"
                      : c.severity === "warn"
                      ? "border-amber-500/30 bg-amber-500/5"
                      : "border-slate-700/80 bg-slate-800/30";
                  const iconColor =
                    c.severity === "pass"
                      ? "text-emerald-400"
                      : c.severity === "critical"
                      ? "text-rose-400"
                      : c.severity === "warn"
                      ? "text-amber-400"
                      : "text-cyan-400";
                  return (
                    <div key={c.id} className={`rounded-lg border p-3.5 ${tone}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                          <span className="text-xs font-semibold text-white">{c.title}</span>
                        </div>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-900/80 text-slate-300">
                          {c.category}
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs font-mono text-cyan-300">{c.observedValue}</div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">{c.summary}</p>
                      {c.severity !== "pass" && (
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          <span className="text-slate-300 font-medium">Fix:</span> {c.recommendation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {data.hyperparams && (
            <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white">
                  Decoded SubnetHyperparamsV2 (33 Live On-Chain Parameters)
                </h3>
                <button
                  onClick={() => setShowRawScale(!showRawScale)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-mono"
                >
                  <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                  {showRawScale ? "Hide Raw SCALE Hex" : "Inspect Raw SCALE Hex"}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                {Object.entries(data.hyperparams).map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-lg bg-[#0b0e16] border border-slate-800/70 px-3 py-2"
                  >
                    <div className="text-[10px] text-slate-500 font-mono truncate">{k}</div>
                    <div className="mt-0.5 font-mono text-slate-100 truncate">
                      {typeof v === "boolean" ? (
                        <span className={v ? "text-emerald-400" : "text-slate-400"}>
                          {String(v)}
                        </span>
                      ) : (
                        String(v)
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {showRawScale && (
                <div className="mt-4 space-y-3 pt-4 border-t border-slate-800/80">
                  <div>
                    <div className="text-xs font-mono text-slate-400 mb-1">
                      subnetInfo_getSubnetHyperparamsV2({data.netuid}) — {data.telemetry.hyperparamsRawBytes} bytes
                    </div>
                    <pre className="p-3 rounded-lg bg-[#07090f] border border-slate-800 text-[11px] font-mono text-cyan-300 overflow-x-auto whitespace-pre-wrap break-all">
                      {data.telemetry.hyperparamsRawHex}
                    </pre>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-slate-400 mb-1">
                      subnetInfo_getDynamicInfo({data.netuid}) — {data.telemetry.dynamicRawBytes} bytes
                    </div>
                    <pre className="p-3 rounded-lg bg-[#07090f] border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
                      {data.telemetry.dynamicRawHex}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
