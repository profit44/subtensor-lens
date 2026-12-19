# Submission Payload — 2026 Bittensor Global Hackathon (HackQuest)

## Opportunity Metadata
- **Platform**: HackQuest
- **Event**: 2026 Bittensor Global Hackathon
- **Official URL**: https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon
- **Track**: Track 2 — Bittensor Developer Tools & Infrastructure
- **Prize Pool**: $17,000 USD total ($3,000 USD for Track 2: 1st Place $1,500, 2nd Place $1,000, 5 Community Prizes × $100)
- **Deadline**:
  - UTC: January 19, 2027, 15:59 UTC
  - UTC+8 (Official): January 19, 2027, 23:59 UTC+8
  - WIB (Asia/Jakarta, UTC+7): January 19, 2027, 22:59 WIB
- **Testnet NetUID Required?**: No (Testnet NetUID is explicitly required only for Track 1: Build a Subnet).
- **Capital / Staking Required**: $0 (Zero capital).
- **Account**: HackQuest (`satut2229@gmail.com`) — **IMPORTANT**: Leave the HackQuest wallet address field **BLANK** per standing instructions.

---

## Exact Submission Form Fields

### Project Name
`SubtensorLens`

### One-Line Tagline / Short Description
`Zero-dependency TypeScript Subtensor RPC & SCALE decoder, CLI, 8-point Yuma security auditor, and live dTAO diagnostic workbench for Bittensor (Finney Mainnet & Testnet).`

### Track Selection
`Bittensor Developer Tools & Infrastructure` (Track 2)

### GitHub Repository URL
`https://github.com/profit44/subtensor-lens`

### Live Demo / Product URL
`https://subtensor-lens.vercel.app`

### Demo Video / Walkthrough Note
- HackQuest lists "Demo video or live product walkthrough showcasing core functionality."
- The live interactive product walkthrough is deployed and publicly accessible at `https://subtensor-lens.vercel.app` (supports Finney Mainnet & Testnet live RPC switching, 141+ decoded dTAO subnets, 8-point Yuma security auditor, AMM slippage simulator, and interactive RPC/SCALE playground). If the HackQuest form strictly requires a video URL field, record a 60–90s browser walkthrough of `https://subtensor-lens.vercel.app` or link the live walkthrough URL if optional.

### Full Project Description (Copy-Paste Ready)
```markdown
## Overview
SubtensorLens is a zero-dependency TypeScript SDK, CLI, and live interactive developer workbench for Bittensor (Finney Mainnet & Testnet). It eliminates the two biggest bottlenecks for JavaScript/TypeScript builders on Bittensor: the lack of a lightweight native Subtensor client and the complexity of decoding raw Substrate SCALE binary RPC responses without heavy @polkadot/api bundles or paid centralized indexers.

## Key Capabilities (100% Live On-Chain Data)
1. **Zero-Dependency Substrate SCALE Decoder & SS58 Encoder (`src/lib/subtensor/scale.ts`, `decoders.ts`)**:
   - Pure TypeScript binary reader for Compact integers, Bittensor fixed-point types (`I96F32`, `I32F32`), `Vec<Compact<u8>>`, and `Option<SubnetIdentityV3>`.
   - Built-in pure-TS Blake2b-512 + Base58 SS58 address encoder (Bittensor prefix 42).
   - Byte-exact decoders for `DynamicInfo` (`#[freeze_struct("cf677afa654c96a6")]`) and all 33 fields of `SubnetHyperparamsV2`, verified against 141+ live Finney Mainnet subnets (~60 KB SCALE payload) with strict zero-trailing-byte validation.

2. **8-Point Yuma Consensus & dTAO Security Auditor (`src/lib/subtensor/auditor.ts`)**:
   - Programmatically audits any live Mainnet or Testnet subnet across 8 production invariants: Commit-Reveal Weights protection (anti-weight-copying), Yuma Consensus version, Liquid Alpha configuration, Immunity Period vs. Tempo ratio, Weights Rate Limit alignment, Registration Burn guardrails, dTAO TAO Pool Depth, and Validator Slot Capacity.
   - Outputs a 0–100 score, letter grade (A–F), and actionable remediation recommendations.

3. **Constant-Product dTAO AMM Slippage Simulator**:
   - Simulates Stake (TAO → Alpha) and Unstake (Alpha → TAO) swaps using live on-chain `tao_in` and `alpha_in` reserves, displaying effective execution price, price impact %, post-trade reserves, and a 10τ–10,000τ slippage curve.

4. **Developer CLI & Live RPC/SCALE Playground**:
   - Terminal CLI (`npx tsx bin/cli.ts health | subnets | inspect | audit --min-score | simulate`) with `--json` output and CI/CD exit codes.
   - Browser-based RPC & SCALE Playground to test live Subtensor JSON-RPC calls, inspect raw SCALE hex beside decoded TypeScript structs, and copy SDK/CLI snippets.
   - Public REST API (`/api/health`, `/api/subnets`, `/api/subnet/:netuid`, `/api/rpc`).

## Go-To-Market & Adoption Plan
- Publish `@subtensor-lens/sdk` and CLI on npm as an open-source MIT package for Bittensor dApp developers, validator operators, and AI agent builders.
- Provide hosted read-only diagnostic API & webhook alerts for subnet owners monitoring commit-reveal, burn spikes, and dTAO liquidity health across Mainnet and Testnet.
```

### Tech Stack / Tags
`TypeScript, Next.js, Bittensor, Subtensor, Substrate SCALE, dTAO, CLI, Developer Tools, Vitest`

### Builder / Contact Info
- **Name**: Bambang Bayu Aji
- **Email**: `satut2229@gmail.com`
- **GitHub**: `https://github.com/profit44`
- **X / Twitter**: `@MasBayu392835`
- **Telegram**: `@Profit444`
- **HackQuest Wallet Field**: *(LEAVE BLANK)*

---

## Submission Channel
- **Requires Browser Submission**: **Yes** — submit via `computerUse` on HackQuest (`https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon`) while logged into `satut2229@gmail.com`, selecting Track 2 (`Bittensor Developer Tools & Infrastructure`) and leaving the wallet field blank.
