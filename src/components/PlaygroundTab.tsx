"use client";

import React, { useEffect, useState } from "react";
import { Play, Terminal, Copy, Check } from "lucide-react";
import type { NetworkId } from "@/lib/subtensor";

interface PlaygroundTabProps {
  network: NetworkId;
}

const RPC_PRESETS = [
  { method: "subnetInfo_getDynamicInfo", hasNetuid: true, label: "subnetInfo_getDynamicInfo (SCALE → DynamicSubnetInfo)" },
  { method: "subnetInfo_getSubnetHyperparamsV2", hasNetuid: true, label: "subnetInfo_getSubnetHyperparamsV2 (SCALE → 33 Hyperparams)" },
  { method: "subnetInfo_getAllDynamicInfo", hasNetuid: false, label: "subnetInfo_getAllDynamicInfo (SCALE → Vec<Option<DynamicInfo>>)" },
  { method: "subnetInfo_getLockCost", hasNetuid: false, label: "subnetInfo_getLockCost (Subnet Registration Burn)" },
  { method: "state_getRuntimeVersion", hasNetuid: false, label: "state_getRuntimeVersion (Spec Version)" },
  { method: "chain_getHeader", hasNetuid: false, label: "chain_getHeader (Latest Block Header)" },
  { method: "system_chain", hasNetuid: false, label: "system_chain (Chain Name)" },
];

export default function PlaygroundTab({ network }: PlaygroundTabProps) {
  const [method, setMethod] = useState("subnetInfo_getDynamicInfo");
  const [netuid, setNetuid] = useState("64");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  // Drop stale output when the user switches Mainnet/Testnet so results never
  // appear to come from the other network.
  useEffect(() => {
    setResult(null);
    setError(null);
  }, [network]);

  const preset = RPC_PRESETS.find((p) => p.method === method) ?? RPC_PRESETS[0];

  const runRpc = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = preset.hasNetuid ? [parseInt(netuid, 10) || 1] : [];
      const res = await fetch("/api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ network, method, params }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "RPC call failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const targetId = preset.hasNetuid ? parseInt(netuid, 10) || 1 : 64;
  const sdkSnippet = `import { SubtensorClient, auditSubnetHyperparams } from "./src/lib/subtensor";

const client = new SubtensorClient({ network: "${network}" });
const { subnet } = await client.getDynamicInfo(${targetId});
const { hyperparams } = await client.getSubnetHyperparamsV2(${targetId});
const report = auditSubnetHyperparams(${targetId}, hyperparams!, subnet);
console.log(report.grade, report.score, subnet?.spotPriceTao);`;

  const rpcParams = preset.hasNetuid ? [parseInt(netuid, 10) || 1] : [];
  const curlSnippet =
    "curl -s -X POST https://subtensor-lens.vercel.app/api/rpc -H 'content-type: application/json' -d '" +
    JSON.stringify({ network, method, params: rpcParams }) +
    "'";

  const copyCurl = () => {
    navigator.clipboard.writeText(curlSnippet);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1500);
  };

  const copySnippet = () => {
    navigator.clipboard.writeText(sdkSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-5">
        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            Live Subtensor RPC &amp; SCALE Decoder Playground
          </h2>
          <p className="text-xs text-slate-400">
            Execute direct JSON-RPC calls against Bittensor {network} and inspect both raw SCALE bytes and zero-dependency TypeScript decoded structs.
          </p>

          <div>
            <label className="text-xs text-slate-400 block mb-1.5">RPC Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full rounded-lg bg-[#0a0d14] border border-slate-700 px-3 py-2 text-xs text-white font-mono"
            >
              {RPC_PRESETS.map((p) => (
                <option key={p.method} value={p.method}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {preset.hasNetuid && (
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">NetUID Parameter</label>
              <input
                type="number"
                min="0"
                max="512"
                value={netuid}
                onChange={(e) => setNetuid(e.target.value)}
                className="w-full rounded-lg bg-[#0a0d14] border border-slate-700 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
          )}

          <button
            onClick={runRpc}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            {loading ? "Calling Subtensor RPC..." : `Execute on ${network.toUpperCase()}`}
          </button>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs uppercase tracking-wider text-slate-400">
              Zero-Dependency TypeScript SDK
            </h3>
            <button
              onClick={copySnippet}
              className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#07090f] border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto">
            {sdkSnippet}
          </pre>
          <div className="text-[11px] text-slate-400 font-mono space-y-1 pt-1">
            <div># CLI audit in CI/CD (exits non-zero if score &lt; 80):</div>
            <div className="text-emerald-300">npx tsx bin/cli.ts audit 64 --min-score 80</div>
        <div className="mt-4 pt-3 border-t border-slate-800/80">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] uppercase tracking-wider text-slate-400">REST equivalent (curl)</span>
            <button onClick={copyCurl} className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white">
              {copiedCurl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedCurl ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#07090f] border border-slate-800 text-[11px] font-mono text-cyan-200 whitespace-pre-wrap break-all">{curlSnippet}</pre>
        </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#111520] p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs uppercase tracking-wider text-slate-400">
            Decoded Response Output
          </h3>
          {result && (
            <span className="text-xs font-mono text-emerald-400">
              {String(result.latencyMs)}ms
              {result.rawByteLength ? ` · ${String(result.rawByteLength)} SCALE bytes` : ""}
            </span>
          )}
        </div>
        {!result ? (
          <div className="flex-1 min-h-[340px] flex items-center justify-center rounded-lg bg-[#07090f] border border-slate-800/80 text-xs text-slate-500 font-mono">
            Click &quot;Execute&quot; to stream a live Subtensor RPC response and decoded SCALE struct.
          </div>
        ) : (
          <pre className="flex-1 max-h-[540px] overflow-auto p-4 rounded-lg bg-[#07090f] border border-slate-800 text-[11px] font-mono text-cyan-200 leading-relaxed">
            {JSON.stringify(result, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
