import { NextRequest, NextResponse } from "next/server";
import { NextResponse as NR } from "next/server";
import { SubtensorClient, subnetsToCsv, exportFilename, type NetworkId } from "@/lib/subtensor";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const networkParam = req.nextUrl.searchParams.get("network");
  const network: NetworkId = networkParam === "testnet" ? "testnet" : "mainnet";

  try {
    const client = new SubtensorClient({ network });
    const data = await client.getAllDynamicInfo();
    const format = req.nextUrl.searchParams.get("format");
    if (format === "csv") {
      return new NR(subnetsToCsv(data.subnets), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="' + exportFilename("subnets", network, "csv") + '"',
          "Cache-Control": "public, s-maxage=15, stale-while-revalidate=45",
        },
      });
    }
    if (format === "json-download") {
      return new NR(JSON.stringify({ network, count: data.subnets.length, subnets: data.subnets, fetchedAt: new Date().toISOString() }, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": 'attachment; filename="' + exportFilename("subnets", network, "json") + '"',
        },
      });
    }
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
