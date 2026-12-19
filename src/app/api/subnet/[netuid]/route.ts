import { NextRequest, NextResponse } from "next/server";
import { SubtensorClient, auditSubnetHyperparams, type NetworkId } from "@/lib/subtensor";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ netuid: string }> }
) {
  const { netuid: rawNetuid } = await context.params;
  const netuid = parseInt(rawNetuid, 10);
  if (Number.isNaN(netuid) || netuid < 0 || netuid > 4096) {
    return NextResponse.json({ error: "Invalid netuid parameter" }, { status: 400 });
  }

  const networkParam = req.nextUrl.searchParams.get("network");
  const network: NetworkId = networkParam === "testnet" ? "testnet" : "mainnet";

  try {
    const client = new SubtensorClient({ network });
    const [dynRes, hpRes] = await Promise.all([
      client.getDynamicInfo(netuid),
      client.getSubnetHyperparamsV2(netuid),
    ]);

    if (!dynRes.subnet && !hpRes.hyperparams) {
      return NextResponse.json(
        { error: `Subnet ${netuid} not found on ${network}` },
        { status: 404 }
      );
    }

    const audit = hpRes.hyperparams
      ? auditSubnetHyperparams(netuid, hpRes.hyperparams, dynRes.subnet)
      : null;

    return NextResponse.json(
      {
        network,
        netuid,
        dynamicInfo: dynRes.subnet,
        hyperparams: hpRes.hyperparams,
        audit,
        telemetry: {
          dynamicLatencyMs: dynRes.latencyMs,
          hyperparamsLatencyMs: hpRes.latencyMs,
          dynamicRawBytes: dynRes.rawByteLength,
          hyperparamsRawBytes: hpRes.rawByteLength,
          dynamicRawHex: dynRes.rawHex,
          hyperparamsRawHex: hpRes.rawHex,
        },
        fetchedAt: new Date().toISOString(),
      },
      {
        headers: { "Cache-Control": "public, s-maxage=12, stale-while-revalidate=30" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to inspect subnet" },
      { status: 502 }
    );
  }
}
