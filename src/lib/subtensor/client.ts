import {
  decodeAllDynamicInfo,
  decodeDynamicInfo,
  decodeSubnetHyperparamsV2,
  raoToTao,
} from "./decoders";
import { bytesToHex } from "./scale";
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
}
