import { NextRequest, NextResponse } from "next/server";
import { SubtensorClient, auditsToCsv, exportFilename, type NetworkId } from "@/lib/subtensor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/audits?network=mainnet|testnet&format=json|csv&sort=score|netuid|tao&includeRoot=true|false
 * Fleet-wide 8-point Yuma / dTAO audit of every live subnet.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const network: NetworkId = sp.get("network") === "testnet" ? "testnet" : "mainnet";
  const format = sp.get("format") === "csv" ? "csv" : "json";
  const sort = sp.get("sort") ?? "score";
  const includeRoot = sp.get("includeRoot") === "true";

  try {
    const client = new SubtensorClient({ network, timeoutMs: 25_000 });
    const data = await client.auditAllSubnets();
    let rows = includeRoot ? data.rows : data.rows.filter((r) => r.netuid !== 0);

    rows = [...rows].sort((a, b) => {
      if (sort === "netuid") return a.netuid - b.netuid;
      if (sort === "tao") return b.taoIn - a.taoIn;
      // Default: lowest score first so risky subnets surface; unavailable rows last.
      const sa = a.score < 0 ? 101 : a.score;
      const sb = b.score < 0 ? 101 : b.score;
      return sa - sb || b.taoIn - a.taoIn;
    });

    if (format === "csv") {
      return new NextResponse(auditsToCsv(rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="' + exportFilename("audits", network, "csv") + '"',
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      });
    }

    const scored = rows.filter((r) => r.score >= 0);
    const gradeDistribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    for (const r of scored) gradeDistribution[r.grade] = (gradeDistribution[r.grade] ?? 0) + 1;
    const commitRevealDisabled = scored.filter((r) => r.commitRevealWeightsEnabled === false).length;
    const averageScore = scored.length
      ? Math.round((scored.reduce((s, r) => s + r.score, 0) / scored.length) * 10) / 10
      : null;

    return NextResponse.json(
      {
        network,
        subnetCount: data.subnetCount,
        auditedCount: scored.length,
        unavailableCount: data.unavailableCount,
        includeRoot,
        sort,
        summary: { averageScore, gradeDistribution, commitRevealDisabled },
        rpcBatchCalls: data.rpcCalls,
        latencyMs: data.latencyMs,
        rows,
        fetchedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to audit subnets" },
      { status: 502 }
    );
  }
}
