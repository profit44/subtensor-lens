import type { DynamicSubnetInfo, NetworkId } from "./types";

/**
 * Developer export utilities: turn decoded live DynamicInfo rows into
 * CSV / JSON downloads that data teams, notebooks, and CI jobs can consume.
 */

export const SUBNET_EXPORT_COLUMNS = [
  "netuid",
  "subnetName",
  "tokenSymbol",
  "ownerHotkey",
  "ownerColdkey",
  "tempo",
  "blocksSinceLastStep",
  "epochProgressPct",
  "taoIn",
  "alphaIn",
  "alphaOut",
  "spotPriceTao",
  "movingPrice",
  "alphaMarketCapTao",
  "subnetVolumeTao",
  "taoInEmission",
  "alphaInEmission",
  "alphaOutEmission",
  "networkRegisteredAt",
  "identityGithubRepo",
  "identitySubnetUrl",
] as const;

/** Spreadsheet formula-injection guard for text cells coming from on-chain identity strings. */
function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : String(value);
  if (typeof value !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function subnetsToCsv(subnets: DynamicSubnetInfo[]): string {
  const lines = [SUBNET_EXPORT_COLUMNS.join(",")];
  for (const s of subnets) {
    const row: Record<(typeof SUBNET_EXPORT_COLUMNS)[number], unknown> = {
      netuid: s.netuid,
      subnetName: s.subnetName,
      tokenSymbol: s.tokenSymbol,
      ownerHotkey: s.ownerHotkey,
      ownerColdkey: s.ownerColdkey,
      tempo: s.tempo,
      blocksSinceLastStep: s.blocksSinceLastStep,
      epochProgressPct: Number(s.epochProgressPct.toFixed(2)),
      taoIn: s.taoIn,
      alphaIn: s.alphaIn,
      alphaOut: s.alphaOut,
      spotPriceTao: s.spotPriceTao,
      movingPrice: s.movingPrice,
      alphaMarketCapTao: s.alphaMarketCapTao,
      subnetVolumeTao: s.subnetVolumeTao,
      taoInEmission: s.taoInEmission,
      alphaInEmission: s.alphaInEmission,
      alphaOutEmission: s.alphaOutEmission,
      networkRegisteredAt: s.networkRegisteredAt,
      identityGithubRepo: s.subnetIdentity?.githubRepo ?? "",
      identitySubnetUrl: s.subnetIdentity?.subnetUrl ?? "",
    };
    lines.push(SUBNET_EXPORT_COLUMNS.map((c) => csvCell(row[c])).join(","));
  }
  return lines.join("\n") + "\n";
}

export interface AuditLeaderboardRow {
  netuid: number;
  subnetName: string;
  score: number;
  grade: string;
  passCount: number;
  warnCount: number;
  criticalCount: number;
  commitRevealWeightsEnabled: boolean | null;
  yumaVersion: number | null;
  liquidAlphaEnabled: boolean | null;
  subnetIsActive: boolean | null;
  taoIn: number;
  flaggedChecks: string[];
}

export const AUDIT_EXPORT_COLUMNS = [
  "netuid",
  "subnetName",
  "score",
  "grade",
  "passCount",
  "warnCount",
  "criticalCount",
  "commitRevealWeightsEnabled",
  "yumaVersion",
  "liquidAlphaEnabled",
  "subnetIsActive",
  "taoIn",
  "flaggedChecks",
] as const;

export function auditsToCsv(rows: AuditLeaderboardRow[]): string {
  const lines = [AUDIT_EXPORT_COLUMNS.join(",")];
  for (const r of rows) {
    lines.push(
      AUDIT_EXPORT_COLUMNS.map((c) =>
        csvCell(c === "flaggedChecks" ? r.flaggedChecks.join("; ") : r[c])
      ).join(",")
    );
  }
  return lines.join("\n") + "\n";
}

export function exportFilename(kind: "subnets" | "audits", network: NetworkId, format: "csv" | "json"): string {
  const day = new Date().toISOString().slice(0, 10);
  return `subtensor-lens-${kind}-${network}-${day}.${format}`;
}
