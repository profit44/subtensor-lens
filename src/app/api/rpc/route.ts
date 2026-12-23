import { NextRequest, NextResponse } from "next/server";
import {
  SubtensorClient,
  bytesToHex,
  decodeAllDynamicInfo,
  decodeDynamicInfo,
  decodeSubnetHyperparamsV2,
  raoToTao,
  type NetworkId,
} from "@/lib/subtensor";

export const dynamic = "force-dynamic";

const ALLOWED_METHODS = new Set([
  "system_chain",
  "chain_getHeader",
  "chain_getFinalizedHead",
  "state_getRuntimeVersion",
  "subnetInfo_getLockCost",
  "subnetInfo_getDynamicInfo",
  "subnetInfo_getSubnetHyperparamsV2",
  "subnetInfo_getAllDynamicInfo",
]);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      network?: NetworkId;
      method?: string;
      params?: unknown[];
    };

    const network: NetworkId = body.network === "testnet" ? "testnet" : "mainnet";
    const method = body.method ?? "";
    const params = Array.isArray(body.params) ? body.params : [];

    if (!ALLOWED_METHODS.has(method)) {
      return NextResponse.json(
        {
          error: `Method '${method}' is not in the read-only playground allowlist.`,
          allowedMethods: Array.from(ALLOWED_METHODS),
        },
        { status: 400 }
      );
    }

    const client = new SubtensorClient({ network });
    const { result, latencyMs, rpcUrl } = await client.rpcCall<unknown>(method, params);

    let decoded: unknown = result;
    let rawHex: string | null = null;
    let rawByteLength: number | null = null;

    if (method === "subnetInfo_getDynamicInfo" && Array.isArray(result)) {
      const bytes = Uint8Array.from(result as number[]);
      rawHex = bytesToHex(bytes);
      rawByteLength = bytes.length;
      decoded = decodeDynamicInfo(bytes);
    } else if (method === "subnetInfo_getSubnetHyperparamsV2" && Array.isArray(result)) {
      const bytes = Uint8Array.from(result as number[]);
      rawHex = bytesToHex(bytes);
      rawByteLength = bytes.length;
      decoded = decodeSubnetHyperparamsV2(bytes);
    } else if (method === "subnetInfo_getAllDynamicInfo" && Array.isArray(result)) {
      const bytes = Uint8Array.from(result as number[]);
      rawHex = bytesToHex(bytes.slice(0, 256)) + "...";
      rawByteLength = bytes.length;
      decoded = decodeAllDynamicInfo(bytes);
    } else if (method === "subnetInfo_getLockCost" && (typeof result === "number" || typeof result === "string")) {
      decoded = { rao: String(result), tao: raoToTao(BigInt(result)) };
    }

    return NextResponse.json({
      network,
      rpcUrl,
      method,
      params,
      latencyMs,
      rawByteLength,
      rawHex,
      decoded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "RPC call failed" },
      { status: 502 }
    );
  }
}
