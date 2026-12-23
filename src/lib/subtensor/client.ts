import {
  decodeAllDynamicInfo,
  decodeDynamicInfo,
  decodeSubnetHyperparamsV2,
  raoToTao,
} from "./decoders";
import { bytesToHex } from "./scale";
import { auditSubnetHyperparams } from "./auditor";
import type { AuditLeaderboardRow } from "./export";
import type {
  ChainHealth,
  DynamicSubnetInfo,
  NetworkId,
  SubnetHyperparamsV2,
} from "./types";

export const NETWORK_RPC_URLS: Record<NetworkId, string> = {
  mainnet: "https://entrypoint-finney.opentensor.ai:443",
  testnet: "https://test.finney.opentensor.ai:443",
};

export interface RpcCallResult<T> {
  result: T;
  latencyMs: number;
  rpcUrl: string;
}

export class SubtensorClient {
  public readonly rpcUrl: string;
  public readonly network: NetworkId;
  private readonly timeoutMs: number;

  constructor(options?: { network?: NetworkId; rpcUrl?: string; timeoutMs?: number }) {
    this.network = options?.network ?? "mainnet";
    this.rpcUrl = options?.rpcUrl ?? NETWORK_RPC_URLS[this.network];
    this.timeoutMs = options?.timeoutMs ?? 15_000;
  }

  async rpcCall<T = unknown>(method: string, params: unknown[] = []): Promise<RpcCallResult<T>> {
    const started = performance.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(this.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: controller.signal,
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Subtensor RPC HTTP ${res.status}: ${res.statusText}`);
      }

      const json = (await res.json()) as {
        result?: T;
        error?: { code: number; message: string };
      };

      if (json.error) {
        throw new Error(`Subtensor RPC error (${json.error.code}): ${json.error.message}`);
      }

      return {
        result: json.result as T,
        latencyMs: Math.round(performance.now() - started),
        rpcUrl: this.rpcUrl,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async getTaoMarketPrice(): Promise<{
    usd: number | null;
    marketCapUsd: number | null;
    change24hPct: number | null;
    volume24hUsd: number | null;
  }> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=bittensor&vs_currencies=usd&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true",
        { signal: controller.signal, next: { revalidate: 60 } } as RequestInit
      );
      clearTimeout(timer);
      if (!res.ok) return { usd: null, marketCapUsd: null, change24hPct: null, volume24hUsd: null };
      const data = (await res.json()) as {
        bittensor?: {
          usd?: number;
          usd_market_cap?: number;
          usd_24h_change?: number;
          usd_24h_vol?: number;
        };
      };
      return {
        usd: data.bittensor?.usd ?? null,
        marketCapUsd: data.bittensor?.usd_market_cap ?? null,
        change24hPct: data.bittensor?.usd_24h_change ?? null,
        volume24hUsd: data.bittensor?.usd_24h_vol ?? null,
      };
    } catch {
      return { usd: null, marketCapUsd: null, change24hPct: null, volume24hUsd: null };
    }
  }

  async getChainHealth(): Promise<ChainHealth> {
    const started = performance.now();
    const [chainRes, runtimeRes, headerRes, hashRes, lockCostRes, market] = await Promise.all([
      this.rpcCall<string>("system_chain"),
      this.rpcCall<{ specName: string; specVersion: number; implVersion: number }>(
        "state_getRuntimeVersion"
      ),
      this.rpcCall<{ number: string }>("chain_getHeader"),
      this.rpcCall<string>("chain_getFinalizedHead"),
      this.rpcCall<number | string>("subnetInfo_getLockCost"),
      this.getTaoMarketPrice(),
    ]);

    const lockCostRao = BigInt(lockCostRes.result);
    const blockNumber = parseInt(headerRes.result.number, 16);

    return {
      network: this.network,
      rpcUrl: this.rpcUrl,
      chainName: chainRes.result,
      specName: runtimeRes.result.specName,
      specVersion: runtimeRes.result.specVersion,
      implVersion: runtimeRes.result.implVersion,
      blockNumber,
      blockHash: hashRes.result,
      lockCostRao: lockCostRao.toString(),
      lockCostTao: raoToTao(lockCostRao),
      rpcLatencyMs: Math.round(performance.now() - started),
      taoPriceUsd: market.usd,
      taoMarketCapUsd: market.marketCapUsd,
      tao24hChangePct: market.change24hPct,
      tao24hVolumeUsd: market.volume24hUsd,
      fetchedAt: new Date().toISOString(),
    };
  }

  async getAllDynamicInfo(): Promise<{
    subnets: DynamicSubnetInfo[];
    latencyMs: number;
    rawByteLength: number;
  }> {
    const { result, latencyMs } = await this.rpcCall<number[]>("subnetInfo_getAllDynamicInfo");
    const subnets = decodeAllDynamicInfo(result);
    return { subnets, latencyMs, rawByteLength: result.length };
  }

  async getDynamicInfo(netuid: number): Promise<{
    subnet: DynamicSubnetInfo | null;
    latencyMs: number;
    rawHex: string;
    rawByteLength: number;
  }> {
    const { result, latencyMs } = await this.rpcCall<number[]>("subnetInfo_getDynamicInfo", [
      netuid,
    ]);
    const bytes = Uint8Array.from(result);
    return {
      subnet: decodeDynamicInfo(bytes),
      latencyMs,
      rawHex: bytesToHex(bytes),
      rawByteLength: bytes.length,
    };
  }

  async getSubnetHyperparamsV2(netuid: number): Promise<{
    hyperparams: SubnetHyperparamsV2 | null;
    latencyMs: number;
    rawHex: string;
    rawByteLength: number;
  }> {
    const { result, latencyMs } = await this.rpcCall<number[]>(
      "subnetInfo_getSubnetHyperparamsV2",
      [netuid]
    );
    const bytes = Uint8Array.from(result);
    return {
      hyperparams: decodeSubnetHyperparamsV2(bytes),
      latencyMs,
      rawHex: bytesToHex(bytes),
      rawByteLength: bytes.length,
    };
  }

  /**
   * Sends a JSON-RPC batch (chunked to the public node's limit of 50 calls per batch)
   * and returns results ordered to match the input calls.
   */
  async rpcBatch<T = unknown>(
    calls: { method: string; params?: unknown[] }[]
  ): Promise<{ results: (T | null)[]; latencyMs: number }> {
    const started = performance.now();
    const results: (T | null)[] = new Array(calls.length).fill(null);
    const CHUNK = 50;
    const chunks: { offset: number; calls: { method: string; params?: unknown[] }[] }[] = [];
    for (let i = 0; i < calls.length; i += CHUNK) {
      chunks.push({ offset: i, calls: calls.slice(i, i + CHUNK) });
    }

    const runChunk = async (chunk: { offset: number; calls: { method: string; params?: unknown[] }[] }) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await fetch(this.rpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            chunk.calls.map((c, idx) => ({
              jsonrpc: "2.0",
              id: chunk.offset + idx,
              method: c.method,
              params: c.params ?? [],
            }))
          ),
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Subtensor RPC HTTP " + res.status + ": " + res.statusText);
        }
        const json = (await res.json()) as
          | { id: number; result?: T; error?: { code: number; message: string } }[]
          | { error?: { code: number; message: string } };
        if (!Array.isArray(json)) {
          throw new Error(
            "Subtensor RPC batch error: " + (json.error?.message ?? "unexpected non-array response")
          );
        }
        for (const item of json) {
          if (typeof item.id !== "number" || item.id < 0 || item.id >= calls.length) continue;
          results[item.id] = item.error ? null : ((item.result ?? null) as T | null);
        }
      } finally {
        clearTimeout(timer);
      }
    };

    // Bounded concurrency keeps us polite to the public RPC endpoints.
    const CONCURRENCY = 4;
    for (let i = 0; i < chunks.length; i += CONCURRENCY) {
      await Promise.all(chunks.slice(i, i + CONCURRENCY).map(runChunk));
    }

    return { results, latencyMs: Math.round(performance.now() - started) };
  }

  /**
   * Fleet-wide 8-point audit: decodes every live subnet, batch-fetches each
   * SubnetHyperparamsV2, and scores them with the same auditor used by the
   * single-subnet inspector.
   */
  async auditAllSubnets(): Promise<{
    rows: AuditLeaderboardRow[];
    subnetCount: number;
    unavailableCount: number;
    rpcCalls: number;
    latencyMs: number;
  }> {
    const started = performance.now();
    const { subnets } = await this.getAllDynamicInfo();
    const { results } = await this.rpcBatch<number[]>(
      subnets.map((s) => ({ method: "subnetInfo_getSubnetHyperparamsV2", params: [s.netuid] }))
    );

    const rows: AuditLeaderboardRow[] = [];
    let unavailableCount = 0;
    subnets.forEach((subnet, idx) => {
      const raw = results[idx];
      let hp = null;
      if (Array.isArray(raw) && raw.length > 0) {
        try {
          hp = decodeSubnetHyperparamsV2(Uint8Array.from(raw));
        } catch {
          hp = null;
        }
      }
      if (!hp) {
        unavailableCount++;
        rows.push({
          netuid: subnet.netuid,
          subnetName: subnet.subnetName,
          score: -1,
          grade: "N/A",
          passCount: 0,
          warnCount: 0,
          criticalCount: 0,
          commitRevealWeightsEnabled: null,
          yumaVersion: null,
          liquidAlphaEnabled: null,
          subnetIsActive: null,
          taoIn: subnet.taoIn,
          flaggedChecks: ["SubnetHyperparamsV2 unavailable"],
        });
        return;
      }
      const report = auditSubnetHyperparams(subnet.netuid, hp, subnet);
      rows.push({
        netuid: subnet.netuid,
        subnetName: subnet.subnetName,
        score: report.score,
        grade: report.grade,
        passCount: report.passCount,
        warnCount: report.warnCount,
        criticalCount: report.criticalCount,
        commitRevealWeightsEnabled: hp.commitRevealWeightsEnabled,
        yumaVersion: hp.yumaVersion,
        liquidAlphaEnabled: hp.liquidAlphaEnabled,
        subnetIsActive: hp.subnetIsActive,
        taoIn: subnet.taoIn,
        flaggedChecks: report.checks
          .filter((c) => c.severity === "warn" || c.severity === "critical")
          .map((c) => c.severity + ": " + c.title),
      });
    });

    return {
      rows,
      subnetCount: subnets.length,
      unavailableCount,
      rpcCalls: 1 + Math.ceil(subnets.length / 50),
      latencyMs: Math.round(performance.now() - started),
    };
  }
}
