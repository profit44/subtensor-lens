import { NextRequest, NextResponse } from "next/server";
import { SubtensorClient, type NetworkId } from "@/lib/subtensor";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const networkParam = req.nextUrl.searchParams.get("network");
  const network: NetworkId = networkParam === "testnet" ? "testnet" : "mainnet";

  try {
    const client = new SubtensorClient({ network });
    const health = await client.getChainHealth();
    return NextResponse.json(health, {
      headers: { "Cache-Control": "public, s-maxage=12, stale-while-revalidate=30" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to query Subtensor RPC" },
      { status: 502 }
    );
  }
}
