import { ScaleDecodeError, ScaleReader, encodeSS58 } from "./scale";
import type { DynamicSubnetInfo, SubnetHyperparamsV2, SubnetIdentityV3 } from "./types";

export const RAO_PER_TAO = 1_000_000_000;

export function raoToTao(rao: bigint | number): number {
  if (typeof rao === "number") return rao / RAO_PER_TAO;
  const whole = rao / 1_000_000_000n;
  const frac = rao % 1_000_000_000n;
  return Number(whole) + Number(frac) / RAO_PER_TAO;
}

function readSubnetIdentityV3(reader: ScaleReader): SubnetIdentityV3 {
  return {
    subnetName: reader.readU8VecString(),
    githubRepo: reader.readU8VecString(),
    subnetContact: reader.readU8VecString(),
    subnetUrl: reader.readU8VecString(),
    discord: reader.readU8VecString(),
    description: reader.readU8VecString(),
    logoUrl: reader.readU8VecString(),
    additional: reader.readU8VecString(),
  };
}

function readDynamicInfoFromReader(reader: ScaleReader): DynamicSubnetInfo {
  const netuid = reader.readCompactNumber();
  const ownerHotkey = encodeSS58(reader.readBytes(32), 42);
  const ownerColdkey = encodeSS58(reader.readBytes(32), 42);
  const subnetName = reader.readCompactU8VecString();
  const tokenSymbol = reader.readCompactU8VecString();
  const tempo = reader.readCompactNumber();
  const lastStep = reader.readCompactNumber();
  const blocksSinceLastStep = reader.readCompactNumber();
  const emission = reader.readCompactBigInt();
  const alphaInRao = reader.readCompactBigInt();
  const alphaOutRao = reader.readCompactBigInt();
  const taoInRao = reader.readCompactBigInt();
  const alphaOutEmissionRao = reader.readCompactBigInt();
  const alphaInEmissionRao = reader.readCompactBigInt();
  const taoInEmissionRao = reader.readCompactBigInt();
  const pendingAlphaEmissionRao = reader.readCompactBigInt();
  const pendingRootEmissionRao = reader.readCompactBigInt();
  const subnetVolumeRao = reader.readCompactBigInt();
  const networkRegisteredAt = reader.readCompactNumber();
  const subnetIdentity = reader.readOption(readSubnetIdentityV3);
  const movingPrice = reader.readI96F32();

  const alphaIn = raoToTao(alphaInRao);
  const alphaOut = raoToTao(alphaOutRao);
  const taoIn = raoToTao(taoInRao);
  const spotPriceTao = netuid === 0 ? 1 : alphaIn > 0 ? taoIn / alphaIn : 0;
  const alphaMarketCapTao = alphaOut * spotPriceTao;
  const liquidityDepthRatio = alphaMarketCapTao > 0 ? taoIn / alphaMarketCapTao : 0;
  const epochProgressPct = tempo > 0 ? Math.min(100, (blocksSinceLastStep / tempo) * 100) : 0;

  return {
    netuid,
    ownerHotkey,
    ownerColdkey,
    subnetName: subnetIdentity?.subnetName || subnetName || `Subnet ${netuid}`,
    tokenSymbol: tokenSymbol || `SN${netuid}`,
    tempo,
    lastStep,
    blocksSinceLastStep,
    epochProgressPct,
    emissionRao: emission.toString(),
    alphaInRao: alphaInRao.toString(),
    alphaOutRao: alphaOutRao.toString(),
    taoInRao: taoInRao.toString(),
    alphaIn,
    alphaOut,
    taoIn,
    alphaOutEmission: raoToTao(alphaOutEmissionRao),
    alphaInEmission: raoToTao(alphaInEmissionRao),
    taoInEmission: raoToTao(taoInEmissionRao),
    pendingAlphaEmission: raoToTao(pendingAlphaEmissionRao),
    pendingRootEmission: raoToTao(pendingRootEmissionRao),
    subnetVolumeTao: raoToTao(subnetVolumeRao),
    networkRegisteredAt,
    subnetIdentity,
    movingPrice,
    spotPriceTao,
    alphaMarketCapTao,
    liquidityDepthRatio,
  };
}

/** Decodes SCALE-encoded Option<DynamicInfo> returned by `subnetInfo_getDynamicInfo` */
export function decodeDynamicInfo(bytes: Uint8Array | number[] | string): DynamicSubnetInfo | null {
  const reader = new ScaleReader(bytes);
  const result = reader.readOption(readDynamicInfoFromReader);
  if (reader.remaining !== 0) {
    throw new ScaleDecodeError(
      `Trailing ${reader.remaining} unconsumed bytes after DynamicInfo`,
      reader.position
    );
  }
  return result;
}

/** Decodes SCALE-encoded Vec<Option<DynamicInfo>> returned by `subnetInfo_getAllDynamicInfo` */
export function decodeAllDynamicInfo(bytes: Uint8Array | number[] | string): DynamicSubnetInfo[] {
  const reader = new ScaleReader(bytes);
  const count = reader.readCompactNumber();
  const subnets: DynamicSubnetInfo[] = [];
  for (let i = 0; i < count; i++) {
    const item = reader.readOption(readDynamicInfoFromReader);
    if (item !== null) {
      subnets.push(item);
    }
  }
  if (reader.remaining !== 0) {
    throw new ScaleDecodeError(
      `Trailing ${reader.remaining} unconsumed bytes after Vec<Option<DynamicInfo>>`,
      reader.position
    );
  }
  return subnets;
}

/** Decodes SCALE-encoded Option<SubnetHyperparamsV2> returned by `subnetInfo_getSubnetHyperparamsV2` */
export function decodeSubnetHyperparamsV2(
  bytes: Uint8Array | number[] | string
): SubnetHyperparamsV2 | null {
  const reader = new ScaleReader(bytes);
  const result = reader.readOption((r): SubnetHyperparamsV2 => {
    const rho = r.readCompactNumber();
    const kappa = r.readCompactNumber();
    const immunityPeriod = r.readCompactNumber();
    const minAllowedWeights = r.readCompactNumber();
    const maxWeightsLimit = r.readCompactNumber();
    const tempo = r.readCompactNumber();
    const minDifficulty = r.readCompactBigInt().toString();
    const maxDifficulty = r.readCompactBigInt().toString();
    const weightsVersion = r.readCompactNumber();
    const weightsRateLimit = r.readCompactNumber();
    const adjustmentInterval = r.readCompactNumber();
    const activityCutoff = r.readCompactNumber();
    const registrationAllowed = r.readBool();
    const targetRegsPerInterval = r.readCompactNumber();
    const minBurnTao = raoToTao(r.readCompactBigInt());
    const maxBurnTao = raoToTao(r.readCompactBigInt());
    const bondsMovingAvg = r.readCompactNumber();
    const maxRegsPerBlock = r.readCompactNumber();
    const servingRateLimit = r.readCompactNumber();
    const maxValidators = r.readCompactNumber();
    const adjustmentAlpha = r.readCompactBigInt().toString();
    const difficulty = r.readCompactBigInt().toString();
    const commitRevealPeriod = r.readCompactNumber();
    const commitRevealWeightsEnabled = r.readBool();
    const alphaHigh = r.readCompactNumber();
    const alphaLow = r.readCompactNumber();
    const liquidAlphaEnabled = r.readBool();
    const alphaSigmoidSteepness = r.readI32F32();
    const yumaVersion = r.readCompactNumber();
    const subnetIsActive = r.readBool();
    const transfersEnabled = r.readBool();
    const bondsResetEnabled = r.readBool();
    const userLiquidityEnabled = r.readBool();

    return {
      rho,
      kappa,
      immunityPeriod,
      minAllowedWeights,
      maxWeightsLimit,
      tempo,
      minDifficulty,
      maxDifficulty,
      weightsVersion,
      weightsRateLimit,
      adjustmentInterval,
      activityCutoff,
      registrationAllowed,
      targetRegsPerInterval,
      minBurnTao,
      maxBurnTao,
      bondsMovingAvg,
      maxRegsPerBlock,
      servingRateLimit,
      maxValidators,
      adjustmentAlpha,
      difficulty,
      commitRevealPeriod,
      commitRevealWeightsEnabled,
      alphaHigh,
      alphaLow,
      liquidAlphaEnabled,
      alphaSigmoidSteepness,
      yumaVersion,
      subnetIsActive,
      transfersEnabled,
      bondsResetEnabled,
      userLiquidityEnabled,
    };
  });

  if (reader.remaining !== 0) {
    throw new ScaleDecodeError(
      `Trailing ${reader.remaining} unconsumed bytes after SubnetHyperparamsV2`,
      reader.position
    );
  }
  return result;
}
