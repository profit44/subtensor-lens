import { describe, it, expect } from "vitest";
import {
  subnetsToCsv,
  auditsToCsv,
  SUBNET_EXPORT_COLUMNS,
  type DynamicSubnetInfo,
  type AuditLeaderboardRow,
} from "../src/lib/subtensor";

function fakeSubnet(overrides: Partial<DynamicSubnetInfo> = {}): DynamicSubnetInfo {
  return {
    netuid: 64,
    ownerHotkey: "5CS3g6nVJM6ouns8n9buN9CzFf2C1YDHVcVGRcxoirKs2xbV",
    ownerColdkey: "5FRYKhbmfXPDoHdUUDMx27E3HuMvAzwjzFMMq3rNurUhAyS9",
    subnetName: "Chutes",
    tokenSymbol: "x",
    tempo: 360,
    lastStep: 1,
    blocksSinceLastStep: 129,
    epochProgressPct: 35.833333,
    emissionRao: "0",
    alphaInRao: "0",
    alphaOutRao: "0",
    taoInRao: "0",
    alphaIn: 10,
    alphaOut: 20,
    taoIn: 5,
    alphaOutEmission: 0,
    alphaInEmission: 0,
    taoInEmission: 0,
    pendingAlphaEmission: 0,
    pendingRootEmission: 0,
    subnetVolumeTao: 1,
    networkRegisteredAt: 1,
    subnetIdentity: null,
    movingPrice: 0.5,
    spotPriceTao: 0.5,
    alphaMarketCapTao: 10,
    liquidityDepthRatio: 0.5,
    ...overrides,
  };
}

describe("CSV / JSON export utilities", () => {
  it("writes a header plus one row per subnet", () => {
    const csv = subnetsToCsv([fakeSubnet(), fakeSubnet({ netuid: 1 })]);
    const lines = csv.trimEnd().split("\n");
    expect(lines[0]).toBe(SUBNET_EXPORT_COLUMNS.join(","));
    expect(lines).toHaveLength(3);
    expect(lines[1].startsWith("64,Chutes,")).toBe(true);
    expect(lines[1]).toContain(",35.83,");
  });

  it("escapes commas, quotes, and newlines in on-chain names", () => {
    const csv = subnetsToCsv([fakeSubnet({ subnetName: 'A, "quoted"\nname' })]);
    expect(csv).toContain('"A, ""quoted""\nname"');
  });

  it("neutralizes spreadsheet formula injection in text cells", () => {
    const csv = subnetsToCsv([fakeSubnet({ subnetName: "=HYPERLINK(1)" })]);
    expect(csv).toContain(",'=HYPERLINK(1),");
    // Numeric negatives must stay numeric
    const csv2 = subnetsToCsv([fakeSubnet({ movingPrice: -1 })]);
    expect(csv2).not.toContain("'-1");
  });

  it("serializes fleet audit rows with joined flagged checks", () => {
    const row: AuditLeaderboardRow = {
      netuid: 64,
      subnetName: "Chutes",
      score: 65,
      grade: "D",
      passCount: 5,
      warnCount: 1,
      criticalCount: 1,
      commitRevealWeightsEnabled: false,
      yumaVersion: 2,
      liquidAlphaEnabled: false,
      subnetIsActive: true,
      taoIn: 179088.2,
      flaggedChecks: ["critical: Commit-Reveal Weights Protection", "warn: Yuma Consensus Version"],
    };
    const csv = auditsToCsv([row]);
    const lines = csv.trimEnd().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      "64,Chutes,65,D,5,1,1,false,2,false,true,179088.2,critical: Commit-Reveal Weights Protection; warn: Yuma Consensus Version"
    );
  });
});
