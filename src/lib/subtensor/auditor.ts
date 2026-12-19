import type {
  AuditCheck,
  DynamicSubnetInfo,
  SecurityAuditReport,
  SubnetHyperparamsV2,
  SwapSimulation,
} from "./types";

/**
 * Audits live Bittensor SubnetHyperparamsV2 + DynamicSubnetInfo against 8 security,
 * consensus, and economic invariants used by production subnet operators.
 */
export function auditSubnetHyperparams(
  netuid: number,
  hp: SubnetHyperparamsV2,
  dyn?: DynamicSubnetInfo | null
): SecurityAuditReport {
  const checks: AuditCheck[] = [];

  // 1. Weight-copying protection (Commit-Reveal Weights)
  if (hp.commitRevealWeightsEnabled) {
    checks.push({
      id: "commit-reveal",
      category: "consensus",
      title: "Commit-Reveal Weights Protection",
      severity: "pass",
      observedValue: `Enabled (period: ${hp.commitRevealPeriod} tempo)`,
      summary: "Validators commit encrypted weight hashes before revealing, mitigating free-rider weight copying.",
      recommendation: "Maintain commit-reveal enabled and verify reveal windows match validator cadence.",
    });
  } else {
    checks.push({
      id: "commit-reveal",
      category: "consensus",
      title: "Commit-Reveal Weights Protection",
      severity: netuid === 0 ? "info" : "critical",
      observedValue: "Disabled",
      summary: "Plaintext weights are visible on-chain immediately, exposing validators to free-rider weight copying.",
      recommendation: "Enable commit_reveal_weights_enabled via sudo_set_commit_reveal_weights_enabled.",
    });
  }

  // 2. Yuma Consensus Version
  if (hp.yumaVersion >= 3) {
    checks.push({
      id: "yuma-version",
      category: "consensus",
      title: "Yuma Consensus Version",
      severity: "pass",
      observedValue: `Yuma v${hp.yumaVersion}`,
      summary: "Running modern Yuma Consensus with improved bond clipping and anti-collusion math.",
      recommendation: "No action required.",
    });
  } else {
    checks.push({
      id: "yuma-version",
      category: "consensus",
      title: "Yuma Consensus Version",
      severity: "warn",
      observedValue: `Yuma v${hp.yumaVersion}`,
      summary: "Legacy Yuma Consensus version may exhibit slower convergence or higher bond inertia.",
      recommendation: "Evaluate upgrading to Yuma v3 on testnet before migrating mainnet.",
    });
  }

  // 3. Liquid Alpha configuration
  if (hp.liquidAlphaEnabled) {
    const spreadValid = hp.alphaHigh > hp.alphaLow;
    checks.push({
      id: "liquid-alpha",
      category: "consensus",
      title: "Liquid Alpha Bond Dynamics",
      severity: spreadValid ? "pass" : "warn",
      observedValue: `Enabled (low=${hp.alphaLow}, high=${hp.alphaHigh}, steepness=${hp.alphaSigmoidSteepness.toFixed(1)})`,
      summary: spreadValid
        ? "Liquid Alpha adapts bond responsiveness dynamically to reward early consensus discovery."
        : "Liquid Alpha is enabled but alpha_high <= alpha_low.",
      recommendation: spreadValid
        ? "Monitor validator bond variance after major miner churn."
        : "Set alpha_high strictly greater than alpha_low.",
    });
  } else {
    checks.push({
      id: "liquid-alpha",
      category: "consensus",
      title: "Liquid Alpha Bond Dynamics",
      severity: "info",
      observedValue: "Disabled (Static EMA)",
      summary: "Subnet uses static bond EMA instead of Liquid Alpha adaptive consensus.",
      recommendation: "Consider enabling Liquid Alpha if validators struggle to reward fast-improving miners.",
    });
  }

  // 4. Immunity Period vs Tempo ratio
  const immunityTempos = hp.tempo > 0 ? hp.immunityPeriod / hp.tempo : 0;
  if (immunityTempos >= 5 && immunityTempos <= 40) {
    checks.push({
      id: "immunity-ratio",
      category: "security",
      title: "Miner Immunity Period vs. Tempo",
      severity: "pass",
      observedValue: `${hp.immunityPeriod} blocks (${immunityTempos.toFixed(1)} tempos)`,
      summary: "New miners receive enough evaluation epochs to warm up without stalling deregistration.",
      recommendation: "Keep immunity period between 5x and 40x tempo.",
    });
  } else {
    checks.push({
      id: "immunity-ratio",
      category: "security",
      title: "Miner Immunity Period vs. Tempo",
      severity: "warn",
      observedValue: `${hp.immunityPeriod} blocks (${immunityTempos.toFixed(1)} tempos)`,
      summary:
        immunityTempos < 5
          ? "Short immunity period risks deregistering honest miners before validators evaluate them."
          : "Very long immunity period can allow Sybil/spam miners to occupy UIDs too long.",
      recommendation: "Tune immunity_period to roughly 10x–20x tempo for balanced onboarding and churn.",
    });
  }

  // 5. Weights Rate Limit vs Tempo
  const wrlHealthy = hp.weightsRateLimit > 0 && hp.weightsRateLimit <= hp.tempo;
  checks.push({
    id: "weights-rate-limit",
    category: "operations",
    title: "Weights Rate Limit Alignment",
    severity: wrlHealthy ? "pass" : "warn",
    observedValue: `${hp.weightsRateLimit} blocks (tempo: ${hp.tempo})`,
    summary: wrlHealthy
      ? "Validators can submit weight updates at least once per epoch without hitting rate limits."
      : hp.weightsRateLimit === 0
      ? "Zero rate limit allows unbounded weight spam transactions."
      : "Rate limit exceeds tempo, preventing validators from updating weights every epoch.",
    recommendation: "Set weights_rate_limit between 50 and 100% of tempo (e.g., 100 blocks for 360-block tempo).",
  });

  // 6. Registration Burn Guardrails
  const burnBounded = hp.maxBurnTao >= hp.minBurnTao && hp.minBurnTao >= 0.0005;
  checks.push({
    id: "burn-guardrails",
    category: "economics",
    title: "Registration Burn Guardrails",
    severity: !hp.registrationAllowed ? "info" : burnBounded ? "pass" : "warn",
    observedValue: hp.registrationAllowed
      ? `${hp.minBurnTao.toFixed(4)} – ${hp.maxBurnTao.toFixed(2)} TAO`
      : "Registration Paused",
    summary: !hp.registrationAllowed
      ? "New UID registrations are currently paused on this subnet."
      : burnBounded
      ? "Dynamic burn bounds protect against cheap Sybil flooding while allowing organic miner entry."
      : "Unusually low minimum burn or inverted burn bounds detected.",
    recommendation: "Ensure min_burn >= 0.001 TAO and max_burn scales above Sybil attack break-even.",
  });

  // 7. Subnet Activity & Liquidity Health
  if (!hp.subnetIsActive) {
    checks.push({
      id: "subnet-active",
      category: "operations",
      title: "Subnet Liveness & Emissions",
      severity: "critical",
      observedValue: "Inactive",
      summary: "Subnet is marked inactive on-chain and not receiving active epoch emissions.",
      recommendation: "Activate subnet via start_call once validators and miners are online.",
    });
  } else {
    const taoDepth = dyn?.taoIn ?? 0;
    const shallow = dyn && netuid !== 0 && taoDepth < 50;
    checks.push({
      id: "subnet-active",
      category: "economics",
      title: "Subnet Liveness & dTAO Pool Depth",
      severity: shallow ? "warn" : "pass",
      observedValue: dyn ? `Active · ${taoDepth.toLocaleString(undefined, { maximumFractionDigits: 1 })} TAO pool` : "Active",
      summary: shallow
        ? "Subnet is active, but shallow TAO pool depth (< 50 TAO) causes high stake/unstake slippage."
        : "Subnet is active with healthy dTAO pool liquidity.",
      recommendation: shallow
        ? "Attract validator/community stake to deepen the TAO reserve and reduce AMM price impact."
        : "Monitor TAO reserve depth vs. circulating Alpha market cap.",
    });
  }

  // 8. Validator Slot Capacity & Activity Cutoff
  const validatorHealthy = hp.maxValidators >= 16 && hp.activityCutoff >= hp.tempo * 4;
  checks.push({
    id: "validator-capacity",
    category: "operations",
    title: "Validator Capacity & Activity Cutoff",
    severity: validatorHealthy ? "pass" : "warn",
    observedValue: `maxValidators=${hp.maxValidators}, cutoff=${hp.activityCutoff} blocks`,
    summary: validatorHealthy
      ? "Validator set capacity and inactivity cutoff support decentralized consensus resilience."
      : "Small validator cap or tight activity cutoff increases centralization or accidental stake drop risk.",
    recommendation: "Target max_validators >= 32 (64 default) and activity_cutoff >= 5000 blocks.",
  });

  let score = 100;
  let passCount = 0;
  let warnCount = 0;
  let criticalCount = 0;

  for (const c of checks) {
    if (c.severity === "pass") passCount++;
    else if (c.severity === "warn") {
      warnCount++;
      score -= 10;
    } else if (c.severity === "critical") {
      criticalCount++;
      score -= 25;
    }
  }
  score = Math.max(0, Math.min(100, score));

  const grade: SecurityAuditReport["grade"] =
    score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";

  return {
    netuid,
    score,
    grade,
    passCount,
    warnCount,
    criticalCount,
    checks,
  };
}

/**
 * Simulates a constant-product (x * y = k) dTAO AMM stake or unstake swap
 * using live on-chain tao_in and alpha_in reserves.
 */
export function simulateDtaoSwap(
  netuid: number,
  taoIn: number,
  alphaIn: number,
  inputAmount: number,
  side: "stake_tao_to_alpha" | "unstake_alpha_to_tao"
): SwapSimulation {
  if (inputAmount <= 0 || taoIn <= 0 || alphaIn <= 0) {
    throw new Error("Pool reserves and inputAmount must be strictly positive");
  }

  const k = taoIn * alphaIn;
  const spotPriceTao = taoIn / alphaIn;

  if (side === "stake_tao_to_alpha") {
    const postTaoIn = taoIn + inputAmount;
    const postAlphaIn = k / postTaoIn;
    const outputAmount = alphaIn - postAlphaIn;
    const effectivePriceTao = inputAmount / outputAmount;
    const newSpotPriceTao = postTaoIn / postAlphaIn;
    const priceImpactPct = ((effectivePriceTao - spotPriceTao) / spotPriceTao) * 100;

    return {
      netuid,
      side,
      inputAmount,
      outputAmount,
      spotPriceTao,
      effectivePriceTao,
      priceImpactPct,
      newSpotPriceTao,
      preTaoIn: taoIn,
      preAlphaIn: alphaIn,
      postTaoIn,
      postAlphaIn,
    };
  } else {
    const postAlphaIn = alphaIn + inputAmount;
    const postTaoIn = k / postAlphaIn;
    const outputAmount = taoIn - postTaoIn;
    const effectivePriceTao = outputAmount / inputAmount;
    const newSpotPriceTao = postTaoIn / postAlphaIn;
    const priceImpactPct = ((spotPriceTao - effectivePriceTao) / spotPriceTao) * 100;

    return {
      netuid,
      side,
      inputAmount,
      outputAmount,
      spotPriceTao,
      effectivePriceTao,
      priceImpactPct,
      newSpotPriceTao,
      preTaoIn: taoIn,
      preAlphaIn: alphaIn,
      postTaoIn,
      postAlphaIn,
    };
  }
}
