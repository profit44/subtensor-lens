import { describe, it, expect } from "vitest";
import {
  ScaleReader,
  ScaleDecodeError,
  encodeSS58,
  decodeSubnetHyperparamsV2,
  auditSubnetHyperparams,
  simulateDtaoSwap,
  raoToTao,
  type SubnetHyperparamsV2,
} from "../src/lib/subtensor";

// Real Finney Mainnet SCALE bytes captured from subnetInfo_getSubnetHyperparamsV2(1)
const LIVE_SN1_HYPERPARAMS_BYTES = [
  1, 40, 254, 255, 1, 0, 129, 112, 4, 254, 255, 3, 0, 141, 1, 2, 90, 98, 2, 19,
  0, 0, 100, 167, 179, 182, 224, 13, 42, 83, 1, 0, 145, 1, 193, 1, 89, 77, 1, 8,
  130, 132, 30, 0, 7, 0, 232, 118, 72, 23, 130, 238, 54, 0, 4, 40, 1, 2, 19, 234,
  81, 184, 30, 133, 235, 81, 248, 2, 90, 98, 2, 4, 1, 154, 153, 3, 0, 206, 204,
  2, 0, 0, 0, 0, 0, 0, 232, 3, 0, 0, 8, 1, 1, 0, 0,
];

describe("ScaleReader primitives", () => {
  it("decodes single-byte, two-byte, four-byte, and big-int Compact integers", () => {
    // 0 -> 0x00, 42 -> (42<<2) = 168 (0xa8)
    const r1 = new ScaleReader([0x00, 0xa8]);
    expect(r1.readCompactNumber()).toBe(0);
    expect(r1.readCompactNumber()).toBe(42);
    expect(r1.remaining).toBe(0);

    // 16383 -> mode 1: ((16383 << 2) | 1) = 65533 = 0xfffd -> [0xfd, 0xff]
    const r2 = new ScaleReader([0xfd, 0xff]);
    expect(r2.readCompactNumber()).toBe(16383);

    // 1,000,000 -> mode 2: ((1000000 << 2) | 2) = 4000002 = 0x003d0902 -> [0x02, 0x09, 0x3d, 0x00]
    const r3 = new ScaleReader([0x02, 0x09, 0x3d, 0x00]);
    expect(r3.readCompactNumber()).toBe(1_000_000);

    // Big-int mode: 100 TAO = 100_000_000_000 RAO = 0x174876e800 (5 bytes -> header ((5-4)<<2)|3 = 7)
    const r4 = new ScaleReader([7, 0x00, 0xe8, 0x76, 0x48, 0x17]);
    expect(r4.readCompactBigInt()).toBe(100_000_000_000n);
  });

  it("decodes I32F32 and I96F32 fixed-point numbers accurately", () => {
    // 1000.0 in I32F32 = 1000 * 2^32 = 0x000003e8_00000000
    const r32 = new ScaleReader([0, 0, 0, 0, 0xe8, 0x03, 0, 0]);
    expect(r32.readI32F32()).toBe(1000);

    // 0.5 in I96F32 = 0x00000000_80000000 (16 bytes LE)
    const r96 = new ScaleReader([
      0, 0, 0, 0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(r96.readI96F32()).toBeCloseTo(0.5, 10);
  });

  it("throws ScaleDecodeError on truncated input or invalid bool/option tag", () => {
    expect(() => new ScaleReader([2]).readBool()).toThrow(ScaleDecodeError);
    expect(() => new ScaleReader([9]).readOption((r) => r.readU8())).toThrow(ScaleDecodeError);
    expect(() => new ScaleReader([0x01]).readCompactNumber()).toThrow(ScaleDecodeError);
  });

  it("encodes 32-byte AccountId to valid Bittensor SS58 (prefix 42)", () => {
    // All-zero 32-byte pubkey is well-known Substrate SS58 prefix-42 address:
    // 5C4hrfjw9DjXZTzV3MwzrrAr9P1MJhSrvWGWqi1eSuyUpnhM
    const zeroPubkey = new Uint8Array(32);
    expect(encodeSS58(zeroPubkey, 42)).toBe("5C4hrfjw9DjXZTzV3MwzrrAr9P1MJhSrvWGWqi1eSuyUpnhM");
  });
});

describe("Subtensor SCALE decoders", () => {
  it("decodes live Finney Mainnet SN1 SubnetHyperparamsV2 with zero trailing bytes", () => {
    const hp = decodeSubnetHyperparamsV2(LIVE_SN1_HYPERPARAMS_BYTES);
    expect(hp).not.toBeNull();
    expect(hp!.rho).toBe(10);
    expect(hp!.kappa).toBe(32767);
    expect(hp!.immunityPeriod).toBe(7200);
    expect(hp!.tempo).toBe(99);
    expect(hp!.maxValidators).toBe(128);
    expect(hp!.commitRevealWeightsEnabled).toBe(true);
    expect(hp!.yumaVersion).toBe(2);
    expect(hp!.subnetIsActive).toBe(true);
    expect(hp!.minBurnTao).toBeCloseTo(0.0005, 6);
    expect(hp!.maxBurnTao).toBeCloseTo(100, 6);
    expect(hp!.alphaSigmoidSteepness).toBe(1000);
  });

  it("returns null for Option::None (0x00)", () => {
    expect(decodeSubnetHyperparamsV2([0])).toBeNull();
  });

  it("rejects trailing unconsumed bytes", () => {
    expect(() => decodeSubnetHyperparamsV2([...LIVE_SN1_HYPERPARAMS_BYTES, 0xff])).toThrow(
      ScaleDecodeError
    );
  });

  it("converts RAO to TAO cleanly", () => {
    expect(raoToTao(1_500_000_000n)).toBeCloseTo(1.5, 9);
    expect(raoToTao(179_291_957_330n)).toBeCloseTo(179.29195733, 8);
  });
});

describe("Yuma & dTAO Security Auditor", () => {
  const healthyHp: SubnetHyperparamsV2 = {
    rho: 10,
    kappa: 32767,
    immunityPeriod: 5000,
    minAllowedWeights: 1,
    maxWeightsLimit: 65535,
    tempo: 360,
    minDifficulty: "10000000",
    maxDifficulty: "1000000000000000000",
    weightsVersion: 100,
    weightsRateLimit: 100,
    adjustmentInterval: 360,
    activityCutoff: 5000,
    registrationAllowed: true,
    targetRegsPerInterval: 2,
    minBurnTao: 0.005,
    maxBurnTao: 100,
    bondsMovingAvg: 900000,
    maxRegsPerBlock: 1,
    servingRateLimit: 10,
    maxValidators: 64,
    adjustmentAlpha: "17893341751498265066",
    difficulty: "10000000",
    commitRevealPeriod: 1,
    commitRevealWeightsEnabled: true,
    alphaHigh: 58982,
    alphaLow: 45875,
    liquidAlphaEnabled: true,
    alphaSigmoidSteepness: 1000,
    yumaVersion: 3,
    subnetIsActive: true,
    transfersEnabled: true,
    bondsResetEnabled: false,
    userLiquidityEnabled: true,
  };

  it("awards Grade A (100/100) to a well-hardened Yuma v3 subnet", () => {
    const report = auditSubnetHyperparams(64, healthyHp, null);
    expect(report.score).toBe(100);
    expect(report.grade).toBe("A");
    expect(report.criticalCount).toBe(0);
    expect(report.warnCount).toBe(0);
    expect(report.checks).toHaveLength(8);
  });

  it("flags critical risk when commit-reveal is disabled or subnet is inactive", () => {
    const risky: SubnetHyperparamsV2 = {
      ...healthyHp,
      commitRevealWeightsEnabled: false,
      subnetIsActive: false,
    };
    const report = auditSubnetHyperparams(12, risky, null);
    expect(report.criticalCount).toBe(2);
    expect(report.score).toBeLessThanOrEqual(50);
    expect(report.grade).toBe("F");
  });
});

describe("dTAO Constant-Product AMM Simulator", () => {
  it("preserves constant product k = taoIn * alphaIn on stake and unstake", () => {
    const taoIn = 100_000;
    const alphaIn = 2_000_000;
    const kBefore = taoIn * alphaIn;

    const stakeSim = simulateDtaoSwap(64, taoIn, alphaIn, 1000, "stake_tao_to_alpha");
    expect(stakeSim.postTaoIn * stakeSim.postAlphaIn).toBeCloseTo(kBefore, 2);
    expect(stakeSim.outputAmount).toBeGreaterThan(0);
    expect(stakeSim.priceImpactPct).toBeCloseTo(1.0, 2);
    expect(stakeSim.newSpotPriceTao).toBeGreaterThan(stakeSim.spotPriceTao);

    const unstakeSim = simulateDtaoSwap(64, taoIn, alphaIn, 20_000, "unstake_alpha_to_tao");
    expect(unstakeSim.postTaoIn * unstakeSim.postAlphaIn).toBeCloseTo(kBefore, 2);
    expect(unstakeSim.outputAmount).toBeGreaterThan(0);
    expect(unstakeSim.newSpotPriceTao).toBeLessThan(unstakeSim.spotPriceTao);
  });

  it("throws on non-positive reserves or trade amount", () => {
    expect(() => simulateDtaoSwap(1, 0, 1000, 10, "stake_tao_to_alpha")).toThrow();
    expect(() => simulateDtaoSwap(1, 1000, 1000, -5, "stake_tao_to_alpha")).toThrow();
  });
});
