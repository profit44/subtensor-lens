import { NextRequest, NextResponse } from "next/server";
import { SubtensorClient, type NetworkId } from "@/lib/subtensor";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const networkParam = req.nextUrl.searchParams.get("network");
  const network: NetworkId = networkParam === "testnet" ? "testnet" : "mainnet";

  try {
    const client = new SubtensorClient({ network });
    const data = await client.getAllDynamicInfo();
    return NextResponse.json(
      {
        network,
        count: data.subnets.length,
        latencyMs: data.latencyMs,
        rawByteLength: data.rawByteLength,
        subnets: data.subnets,
        fetchedAt: new Date().toISOString(),
      },
      {
        headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=45" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to decode Subtensor subnets" },
      { status: 502 }
    );
  }
}
