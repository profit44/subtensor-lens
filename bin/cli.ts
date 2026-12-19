#!/usr/bin/env node
import {
  SubtensorClient,
  auditSubnetHyperparams,
  simulateDtaoSwap,
  type NetworkId,
} from "../src/lib/subtensor";

function getFlag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function getNetwork(args: string[]): NetworkId {
  const n = getFlag(args, "network");
  return n === "testnet" ? "testnet" : "mainnet";
}

function printHelp() {
  console.log(`
SubtensorLens CLI — Zero-Dependency Bittensor Subtensor RPC, SCALE Decoder & Auditor

Usage:
  subtensor-lens health [--network mainnet|testnet] [--json]
  subtensor-lens subnets [--network mainnet|testnet] [--top 20] [--sort tao|price|volume] [--json]
  subtensor-lens inspect <netuid> [--network mainnet|testnet] [--json]
  subtensor-lens audit <netuid> [--network mainnet|testnet] [--min-score 70] [--json]
  subtensor-lens simulate <netuid> --amount <num> [--side stake|unstake] [--network mainnet|testnet] [--json]
`);
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const asJson = args.includes("--json");

  if (!cmd || cmd === "--help" || cmd === "-h") {
    printHelp();
    process.exit(0);
  }

  const network = getNetwork(args);
  const client = new SubtensorClient({ network });

  if (cmd === "health") {
    const health = await client.getChainHealth();
    if (asJson) {
      console.log(JSON.stringify(health, null, 2));
      return;
    }
    console.log(`Bittensor (${health.network.toUpperCase()}) — ${health.rpcUrl}`);
    console.log(`  Block:       #${health.blockNumber.toLocaleString()} (${health.blockHash.slice(0, 14)}...)`);
    console.log(`  Runtime:     ${health.specName} v${health.specVersion} (impl ${health.implVersion})`);
    console.log(`  Lock Cost:   ${health.lockCostTao.toFixed(4)} TAO`);
    console.log(`  TAO Price:   ${health.taoPriceUsd ? `$${health.taoPriceUsd.toFixed(2)}` : "N/A"}`);
    console.log(`  RPC Latency: ${health.rpcLatencyMs} ms`);
    return;
  }

  if (cmd === "subnets") {
    const top = parseInt(getFlag(args, "top") ?? "15", 10);
    const sort = getFlag(args, "sort") ?? "tao";
    const { subnets, latencyMs, rawByteLength } = await client.getAllDynamicInfo();
    const sorted = [...subnets]
      .filter((s) => s.netuid > 0)
      .sort((a, b) => {
        if (sort === "price") return b.spotPriceTao - a.spotPriceTao;
        if (sort === "volume") return b.subnetVolumeTao - a.subnetVolumeTao;
        return b.taoIn - a.taoIn;
      })
      .slice(0, top);

    if (asJson) {
      console.log(JSON.stringify({ total: subnets.length, latencyMs, rawByteLength, subnets: sorted }, null, 2));
      return;
    }

    console.log(`Decoded ${subnets.length} live subnets (${rawByteLength.toLocaleString()} SCALE bytes in ${latencyMs}ms)\n`);
    console.log("NETUID  NAME                 SYM   TAO POOL       SPOT (TAO)   MOVING       EPOCH");
    console.log("------  -------------------  ----  -------------  -----------  -----------  -----");
    for (const s of sorted) {
      console.log(
        `SN${String(s.netuid).padEnd(4)}  ${s.subnetName.slice(0, 19).padEnd(19)}  ${s.tokenSymbol.slice(0, 4).padEnd(4)}  ${s.taoIn.toFixed(1).padStart(13)}  ${s.spotPriceTao.toFixed(6).padStart(11)}  ${s.movingPrice.toFixed(6).padStart(11)}  ${s.epochProgressPct.toFixed(0).padStart(4)}%`
      );
    }
    return;
  }

  if (cmd === "inspect") {
    const netuid = parseInt(args[1] ?? "", 10);
    if (Number.isNaN(netuid)) {
      console.error("Usage: subtensor-lens inspect <netuid>");
      process.exit(1);
    }
    const [dynRes, hpRes] = await Promise.all([
      client.getDynamicInfo(netuid),
      client.getSubnetHyperparamsV2(netuid),
    ]);
    if (asJson) {
      console.log(JSON.stringify({ dynamicInfo: dynRes.subnet, hyperparams: hpRes.hyperparams }, null, 2));
      return;
    }
    console.log(`Subnet SN${netuid} (${dynRes.subnet?.subnetName ?? "Unknown"})`);
    console.log(`  Owner Coldkey: ${dynRes.subnet?.ownerColdkey}`);
    console.log(`  TAO Pool:      ${dynRes.subnet?.taoIn.toFixed(2)} TAO | Alpha In: ${dynRes.subnet?.alphaIn.toFixed(2)}`);
    console.log(`  Spot Price:    ${dynRes.subnet?.spotPriceTao.toFixed(6)} TAO | Moving: ${dynRes.subnet?.movingPrice.toFixed(6)}`);
    if (hpRes.hyperparams) {
      const hp = hpRes.hyperparams;
      console.log(`  Yuma Version:  v${hp.yumaVersion} | Commit-Reveal: ${hp.commitRevealWeightsEnabled} | Liquid Alpha: ${hp.liquidAlphaEnabled}`);
      console.log(`  Tempo:         ${hp.tempo} | Immunity: ${hp.immunityPeriod} | Max Validators: ${hp.maxValidators}`);
    }
    return;
  }

  if (cmd === "audit") {
    const netuid = parseInt(args[1] ?? "", 10);
    const minScore = parseInt(getFlag(args, "min-score") ?? "70", 10);
    if (Number.isNaN(netuid)) {
      console.error("Usage: subtensor-lens audit <netuid>");
      process.exit(1);
    }
    const [dynRes, hpRes] = await Promise.all([
      client.getDynamicInfo(netuid),
      client.getSubnetHyperparamsV2(netuid),
    ]);
    if (!hpRes.hyperparams) {
      console.error(`Subnet ${netuid} not found on ${network}`);
      process.exit(1);
    }
    const report = auditSubnetHyperparams(netuid, hpRes.hyperparams, dynRes.subnet);
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`Security & Incentive Audit — SN${netuid} (${dynRes.subnet?.subnetName ?? "Subnet"})`);
      console.log(`  Score: ${report.score}/100 (Grade ${report.grade}) | Pass: ${report.passCount} | Warn: ${report.warnCount} | Critical: ${report.criticalCount}\n`);
      for (const c of report.checks) {
        const tag = c.severity.toUpperCase().padEnd(8);
        console.log(`  [${tag}] ${c.title}: ${c.observedValue}`);
        console.log(`             ${c.summary}`);
      }
    }
    if (report.score < minScore) {
      process.exit(1);
    }
    return;
  }

  if (cmd === "simulate") {
    const netuid = parseInt(args[1] ?? "", 10);
    const amount = parseFloat(getFlag(args, "amount") ?? "100");
    const sideArg = getFlag(args, "side") ?? "stake";
    if (Number.isNaN(netuid) || Number.isNaN(amount) || amount <= 0) {
      console.error("Usage: subtensor-lens simulate <netuid> --amount <num> [--side stake|unstake]");
      process.exit(1);
    }
    const { subnet } = await client.getDynamicInfo(netuid);
    if (!subnet) {
      console.error(`Subnet ${netuid} not found`);
      process.exit(1);
    }
    const side = sideArg === "unstake" ? "unstake_alpha_to_tao" : "stake_tao_to_alpha";
    const sim = simulateDtaoSwap(netuid, subnet.taoIn, subnet.alphaIn, amount, side);
    if (asJson) {
      console.log(JSON.stringify(sim, null, 2));
      return;
    }
    console.log(`dTAO AMM Simulation — SN${netuid} (${subnet.subnetName})`);
    console.log(`  Action:          ${side === "stake_tao_to_alpha" ? `Stake ${amount} TAO → Alpha` : `Unstake ${amount} Alpha → TAO`}`);
    console.log(`  Estimated Out:   ${sim.outputAmount.toFixed(4)} ${side === "stake_tao_to_alpha" ? subnet.tokenSymbol : "TAO"}`);
    console.log(`  Spot Price:      ${sim.spotPriceTao.toFixed(6)} TAO`);
    console.log(`  Effective Price: ${sim.effectivePriceTao.toFixed(6)} TAO`);
    console.log(`  Price Impact:    ${sim.priceImpactPct.toFixed(3)}%`);
    return;
  }

  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
