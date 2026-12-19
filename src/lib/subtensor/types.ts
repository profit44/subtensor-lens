export type NetworkId = "mainnet" | "testnet";

export interface SubnetIdentityV3 {
  subnetName: string;
  githubRepo: string;
  subnetContact: string;
  subnetUrl: string;
  discord: string;
  description: string;
  logoUrl: string;
  additional: string;
}

export interface DynamicSubnetInfo {
  netuid: number;
  ownerHotkey: string;
  ownerColdkey: string;
  subnetName: string;
  tokenSymbol: string;
  tempo: number;
  lastStep: number;
  blocksSinceLastStep: number;
  epochProgressPct: number;
  emissionRao: string;
  alphaInRao: string;
  alphaOutRao: string;
  taoInRao: string;
  alphaIn: number;
  alphaOut: number;
  taoIn: number;
  alphaOutEmission: number;
  alphaInEmission: number;
  taoInEmission: number;
  pendingAlphaEmission: number;
  pendingRootEmission: number;
  subnetVolumeTao: number;
  networkRegisteredAt: number;
  subnetIdentity: SubnetIdentityV3 | null;
  movingPrice: number;
  /** Live AMM spot price: taoIn / alphaIn (in TAO per Alpha) */
  spotPriceTao: number;
  /** Estimated Alpha circulating market cap in TAO: alphaOut * spotPriceTao */
  alphaMarketCapTao: number;
  /** Pool liquidity ratio: taoIn / (alphaMarketCapTao || 1) */
  liquidityDepthRatio: number;
}

export interface SubnetHyperparamsV2 {
  rho: number;
  kappa: number;
  immunityPeriod: number;
  minAllowedWeights: number;
  maxWeightsLimit: number;
  tempo: number;
  minDifficulty: string;
  maxDifficulty: string;
  weightsVersion: number;
  weightsRateLimit: number;
  adjustmentInterval: number;
  activityCutoff: number;
  registrationAllowed: boolean;
  targetRegsPerInterval: number;
  minBurnTao: number;
  maxBurnTao: number;
  bondsMovingAvg: number;
  maxRegsPerBlock: number;
  servingRateLimit: number;
  maxValidators: number;
  adjustmentAlpha: string;
  difficulty: string;
  commitRevealPeriod: number;
  commitRevealWeightsEnabled: boolean;
  alphaHigh: number;
  alphaLow: number;
  liquidAlphaEnabled: boolean;
  alphaSigmoidSteepness: number;
  yumaVersion: number;
  subnetIsActive: boolean;
  transfersEnabled: boolean;
  bondsResetEnabled: boolean;
  userLiquidityEnabled: boolean;
}

export interface ChainHealth {
  network: NetworkId;
  rpcUrl: string;
  chainName: string;
  specName: string;
  specVersion: number;
  implVersion: number;
  blockNumber: number;
  blockHash: string;
  lockCostRao: string;
  lockCostTao: number;
  rpcLatencyMs: number;
  taoPriceUsd: number | null;
  taoMarketCapUsd: number | null;
  tao24hChangePct: number | null;
  tao24hVolumeUsd: number | null;
  fetchedAt: string;
}

export type AuditSeverity = "pass" | "info" | "warn" | "critical";

export interface AuditCheck {
  id: string;
  category: "consensus" | "economics" | "security" | "operations";
  title: string;
  severity: AuditSeverity;
  summary: string;
  recommendation: string;
  observedValue: string;
}

export interface SecurityAuditReport {
  netuid: number;
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  passCount: number;
  warnCount: number;
  criticalCount: number;
  checks: AuditCheck[];
}

export interface SwapSimulation {
  netuid: number;
  side: "stake_tao_to_alpha" | "unstake_alpha_to_tao";
  inputAmount: number;
  outputAmount: number;
  spotPriceTao: number;
  effectivePriceTao: number;
  priceImpactPct: number;
  newSpotPriceTao: number;
  preTaoIn: number;
  preAlphaIn: number;
  postTaoIn: number;
  postAlphaIn: number;
}
