# SubtensorLens

**Zero-Dependency TypeScript Subtensor RPC & SCALE Decoder, CLI, Security Auditor, and Live dTAO Diagnostic Workbench for Bittensor (Finney Mainnet & Testnet).**

Built for the **2026 Bittensor Global Hackathon — Track 2: Bittensor Developer Tools & Infrastructure**.

- **Live Workbench Demo**: https://subtensor-lens.vercel.app
- **GitHub Repository**: https://github.com/profit44/subtensor-lens

---

## Why SubtensorLens?

TypeScript and JavaScript developers building dashboards, trading bots, validator monitors, or AI applications on Bittensor face three recurring friction points:

1. **Python-only official SDK**: `bittensor` / `btcli` are Python-first, leaving Node.js, Edge/Serverless, and browser developers without a lightweight native SDK.
2. **Opaque SCALE binary RPC payloads**: Calling Subtensor's public JSON-RPC (`subnetInfo_getAllDynamicInfo`, `subnetInfo_getDynamicInfo`, `subnetInfo_getSubnetHyperparamsV2`) returns raw SCALE-encoded byte arrays containing Bittensor-specific fixed-point types (`I96F32`, `I32F32`), `Vec<Compact<u8>>`, and `Option<SubnetIdentityV3>`. Decoding them typically requires multi-megabyte `@polkadot/api` bundles or paid centralized indexer API keys.
3. **No instant hyperparameter auditing or dTAO slippage modeling**: Subnet owners and validators lack a fast, zero-setup way to audit live Yuma Consensus & commit-reveal security posture or simulate constant-product dTAO AMM slippage against live reserves.

**SubtensorLens solves all three with zero external crypto/Substrate runtime dependencies.**

---

## Architecture & Core Modules

| Module | Path | Description |
| --- | --- | --- |
| **SCALE Binary Reader & SS58 Encoder** | `src/lib/subtensor/scale.ts` | Pure TypeScript Substrate SCALE reader (`Compact<u8/u16/u64/u128>`, `I32F32`, `I96F32`, `Option<T>`, `Vec<Compact<u8>>`) + pure-TS Blake2b-512 & Base58 SS58 encoder (Bittensor prefix `42`). |
| **Frozen Struct Decoders** | `src/lib/subtensor/decoders.ts` | Exact byte-level decoders for `DynamicInfo` (`#[freeze_struct("cf677afa654c96a6")]`), `SubnetIdentityV3`, and all 33 fields of `SubnetHyperparamsV2`, with strict zero-trailing-byte validation. |
| **Yuma & dTAO Security Auditor** | `src/lib/subtensor/auditor.ts` | 8-point automated security & incentive diagnostic engine scoring subnets 0–100 (Grades A–F) on Commit-Reveal, Yuma version, Liquid Alpha, Immunity/Tempo ratio, Weights Rate Limit, Registration Burn guardrails, Pool Depth, and Validator Capacity. |
| **dTAO AMM Slippage Simulator** | `src/lib/subtensor/auditor.ts` | Exact constant-product (`tao_in × alpha_in = k`) stake/unstake execution & price impact simulator using live on-chain reserves. |
| **Typed Subtensor RPC Client** | `src/lib/subtensor/client.ts` | Works out-of-the-box with Finney Mainnet (`entrypoint-finney.opentensor.ai:443`), Bittensor Testnet (`test.finney.opentensor.ai:443`), or any custom Subtensor RPC node. |
| **CLI for CI/CD & Terminal Ops** | `bin/cli.ts` | Commands for `health`, `subnets`, `inspect`, `audit --min-score`, and `simulate`, with `--json` output and non-zero exit codes for CI pipelines. |
| **Interactive Web Workbench & REST API** | `src/app/`, `src/components/` | Next.js 15 App Router dashboard with live Mainnet/Testnet toggle, 141+ subnet dTAO Explorer, Security Auditor, Slippage Curve Simulator, and RPC/SCALE Playground. |

---

## Quick Start

### 1. Install & Run Locally
```bash
git clone https://github.com/profit44/subtensor-lens.git
cd subtensor-lens
npm install
npm run dev
```

### 2. Run Automated Tests (Vitest)
```bash
npm test
npm run lint
npm run build
```

### 3. Use the CLI (Mainnet or Testnet)
```bash
# Live chain health & registration burn cost
npx tsx bin/cli.ts health --network mainnet
npx tsx bin/cli.ts health --network testnet

# Top 15 live dTAO subnets by TAO reserve depth
npx tsx bin/cli.ts subnets --top 15 --sort tao

# Inspect & run 8-point security audit (exits 1 if score < 80 for CI/CD)
npx tsx bin/cli.ts inspect 64
npx tsx bin/cli.ts audit 64 --min-score 80

# Simulate staking 250 TAO into SN64
npx tsx bin/cli.ts simulate 64 --amount 250 --side stake
```

### 4. Use the Zero-Dependency TypeScript SDK
```ts
import {
  SubtensorClient,
  auditSubnetHyperparams,
  simulateDtaoSwap,
} from "./src/lib/subtensor";

const client = new SubtensorClient({ network: "mainnet" });
const { subnets } = await client.getAllDynamicInfo();
const { hyperparams } = await client.getSubnetHyperparamsV2(64);
const sn64 = subnets.find((s) => s.netuid === 64)!;

const audit = auditSubnetHyperparams(64, hyperparams!, sn64);
const swap = simulateDtaoSwap(64, sn64.taoIn, sn64.alphaIn, 500, "stake_tao_to_alpha");
console.log({ grade: audit.grade, score: audit.score, priceImpactPct: swap.priceImpactPct });
```

---

## Public REST API Endpoints

- `GET /api/health?network=mainnet|testnet` — Live block height, runtime specVersion, subnet LockCost, RPC latency, and TAO/USD market feed.
- `GET /api/subnets?network=mainnet|testnet` — All live decoded `DynamicSubnetInfo` structs with spot price, moving EMA price, pool reserves, and epoch progress.
- `GET /api/subnet/:netuid?network=mainnet|testnet` — Deep subnet inspection: `DynamicInfo`, `SubnetHyperparamsV2`, 8-point `SecurityAuditReport`, and raw SCALE hex telemetry.
- `POST /api/rpc` — Read-only allowlisted Subtensor JSON-RPC proxy with automatic SCALE decoding.

---

## License

MIT
