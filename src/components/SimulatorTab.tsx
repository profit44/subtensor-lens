"use client";

import React, { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { ArrowLeftRight, TrendingDown } from "lucide-react";
import { simulateDtaoSwap, type DynamicSubnetInfo } from "@/lib/subtensor";

interface SimulatorTabProps {
  subnets: DynamicSubnetInfo[];
  taoPriceUsd: number | null;
  selectedNetuid: number;
  onSelectNetuid: (netuid: number) => void;
}

export default function SimulatorTab({
  subnets,
  taoPriceUsd,
  selectedNetuid,
  onSelectNetuid,
}: SimulatorTabProps) {
  const tradableSubnets = useMemo(
    () => subnets.filter((s) => s.netuid > 0 && s.taoIn > 0 && s.alphaIn > 0),
    [subnets]
  );

  const activeSubnet = useMemo(() => {
    return (
      tradableSubnets.find((s) => s.netuid === selectedNetuid) ??
      [...tradableSubnets].sort((a, b) => b.taoIn - a.taoIn)[0] ??
      null
    );
  }, [tradableSubnets, selectedNetuid]);

  const [side, setSide] = useState<"stake_tao_to_alpha" | "unstake_alpha_to_tao">(
    "stake_tao_to_alpha"
  );
  const [amountStr, setAmountStr] = useState("250");

  const amount = Math.max(0.01, parseFloat(amountStr) || 0);

  const simulation = useMemo(() => {
    if (!activeSubnet || amount <= 0) return null;
    try {
      return simulateDtaoSwap(
        activeSubnet.netuid,
        activeSubnet.taoIn,
        activeSubnet.alphaIn,
        amount,
        side
      );
    } catch {
      return null;
    }
  }, [activeSubnet, amount, side]);

  const impactCurve = useMemo(() => {
    if (!activeSubnet) return [];
    const steps = [10, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
    return steps.map((sz) => {
      const s = simulateDtaoSwap(
        activeSubnet.netuid,
        activeSubnet.taoIn,
        activeSubnet.alphaIn,
        sz,
        "stake_tao_to_alpha"
      );
      return {
        taoSize: `${sz}τ`,
        impactPct: Number(s.priceImpactPct.toFixed(3)),
        effectivePrice: Number(s.effectivePriceTao.toFixed(6)),
      };
    });
  }, [activeSubnet]);

  if (!activeSubnet) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#111520] p-8 text-center text-slate-400">
        No active dTAO pools loaded yet.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#111520] p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
            dTAO Constant-Product AMM Simulator
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Computes exact <code className="text-cyan-300">tao_in × alpha_in = k</code> execution output and slippage against live on-chain reserves.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1.5">Select Subnet Pool</label>
            <select
              value={activeSubnet.netuid}
              onChange={(e) => onSelectNetuid(parseInt(e.target.value, 10))}
              className="w-full rounded-lg bg-[#0a0d14] border border-slate-700 px-3 py-2 text-sm text-white font-mono"
            >
              {[...tradableSubnets]
                .sort((a, b) => b.taoIn - a.taoIn)
                .map((s) => (
                  <option key={s.netuid} value={s.netuid}>
                    SN{s.netuid} — {s.subnetName} ({Math.round(s.taoIn).toLocaleString()} τ pool)
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setSide("stake_tao_to_alpha")}
              className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                side === "stake_tao_to_alpha"
                  ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                  : "bg-[#0a0d14] border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              Stake (TAO → {activeSubnet.tokenSymbol})
            </button>
            <button
              onClick={() => setSide("unstake_alpha_to_tao")}
              className={`py-2 rounded-lg text-xs font-medium border transition-colors ${
                side === "unstake_alpha_to_tao"
                  ? "bg-amber-500/15 border-amber-500/50 text-amber-300"
                  : "bg-[#0a0d14] border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              Unstake ({activeSubnet.tokenSymbol} → TAO)
            </button>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1.5">
              Input Amount ({side === "stake_tao_to_alpha" ? "TAO" : activeSubnet.tokenSymbol})
            </label>
            <input
              type="number"
              min="0.01"
              step="10"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="w-full rounded-lg bg-[#0a0d14] border border-slate-700 px-3 py-2 text-base text-white font-mono focus:outline-none focus:border-cyan-500"
            />
            <div className="flex gap-1.5 mt-2">
              {[10, 100, 500, 1000, 5000].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setAmountStr(String(preset))}
                  className="flex-1 py-1 rounded bg-slate-800/80 hover:bg-slate-700 text-[11px] font-mono text-slate-300"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {simulation && (
          <div className="rounded-xl bg-[#0a0d14] border border-slate-800 p-4 space-y-2.5 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">Estimated Output</span>
              <span className="text-emerald-300 font-semibold text-sm">
                {simulation.outputAmount.toLocaleString(undefined, { maximumFractionDigits: 4 })}{" "}
                {side === "stake_tao_to_alpha" ? activeSubnet.tokenSymbol : "TAO"}
              </span>
            </div>
            {taoPriceUsd && (
              <div className="flex justify-between">
                <span className="text-slate-400">Notional Value (USD)</span>
                <span className="text-slate-300">
                  $
                  {(
                    (side === "stake_tao_to_alpha" ? simulation.inputAmount : simulation.outputAmount) *
                    taoPriceUsd
                  ).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-800/80">
              <span className="text-slate-400">Current Spot Price</span>
              <span className="text-slate-200">{simulation.spotPriceTao.toFixed(6)} τ</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Effective Execution Price</span>
              <span className="text-cyan-300">{simulation.effectivePriceTao.toFixed(6)} τ</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Post-Trade Spot Price</span>
              <span className="text-slate-200">{simulation.newSpotPriceTao.toFixed(6)} τ</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Price Impact / Slippage</span>
              <span
                className={
                  simulation.priceImpactPct > 5
                    ? "text-rose-400 font-semibold"
                    : simulation.priceImpactPct > 1
                    ? "text-amber-300 font-semibold"
                    : "text-emerald-400 font-semibold"
                }
              >
                {simulation.priceImpactPct.toFixed(3)}%
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-1">
            <TrendingDown className="w-4 h-4 text-amber-400" />
            SN{activeSubnet.netuid} ({activeSubnet.subnetName}) — Stake Slippage Curve (10τ → 10,000τ)
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Live TAO reserve: {activeSubnet.taoIn.toLocaleString(undefined, { maximumFractionDigits: 1 })} τ ·
            Alpha reserve: {activeSubnet.alphaIn.toLocaleString(undefined, { maximumFractionDigits: 1 })} {activeSubnet.tokenSymbol}
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={impactCurve} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="slippageGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="taoSize" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0c101a",
                    borderColor: "#1e293b",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                  formatter={(v: number) => [`${v}%`, "Price Impact"]}
                />
                <Area
                  type="monotone"
                  dataKey="impactPct"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  fill="url(#slippageGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {simulation && (
          <div className="rounded-xl border border-slate-800/90 bg-[#111520] p-5">
            <h4 className="text-xs uppercase tracking-wider text-slate-400 mb-3">
              Pool Reserve State Transition
            </h4>
            <div className="grid grid-cols-2 gap-4 text-xs font-mono">
              <div className="rounded-lg bg-[#0b0e16] border border-slate-800 p-3">
                <div className="text-slate-500">Pre-Trade Reserves</div>
                <div className="mt-1 text-slate-200">
                  TAO: {simulation.preTaoIn.toLocaleString(undefined, { maximumFractionDigits: 2 })} τ
                </div>
                <div className="text-slate-200">
                  Alpha: {simulation.preAlphaIn.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="rounded-lg bg-[#0b0e16] border border-slate-800 p-3">
                <div className="text-slate-500">Post-Trade Reserves</div>
                <div className="mt-1 text-cyan-300">
                  TAO: {simulation.postTaoIn.toLocaleString(undefined, { maximumFractionDigits: 2 })} τ
                </div>
                <div className="text-cyan-300">
                  Alpha: {simulation.postAlphaIn.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
