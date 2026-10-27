# 🏢 BondFlow: Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol

<p align="center">
  <img src="https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity&logoColor=white" alt="Solidity" />
  <img src="https://img.shields.io/badge/Foundry-1.8.6-orange?logo=ethereum&logoColor=white" alt="Foundry" />
  <img src="https://img.shields.io/badge/Tests-101%2F101%20Passing-success?logo=checkmarx&logoColor=white" alt="Tests" />
  <img src="https://img.shields.io/badge/Chainlink-Price%20Feeds%20%26%20Keepers-375BD2?logo=chainlink&logoColor=white" alt="Chainlink" />
  <img src="https://img.shields.io/badge/Frontend-React%2019%20%7C%20Vite%20%7C%20Tailwind-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" />
</p>

---

## 📌 Course & Project Overview

* **Subject:** Blockchain Engineering (FinTech Track)
* **Academic Rubric Alignment:**
  * **Problem Statement 7:** Multi-Signature & Decentralized Escrow Settlement
  * **Problem Statement 8:** Decentralized Identity & Credit Scoring Protocol
* **Core Value Proposition:** Eliminating arbitrary security deposit deductions, landlord-tenant friction, and locked capital inefficiency through cryptographic proofs, dynamic oracles, automated time-locks, and Soulbound reputation badges.

---

## 👥 Engineering Team & Role Allocation

| Member | Title & Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Saket** | **Lead Protocol & Security Architect** | Core `BondFlow.sol` escrow state machine, Chainlink ETH/USD oracle math, automated anti-ghosting keeper triggers, reentrancy defense, custom errors, gas optimization, and 72 audit/unit tests. |
| **Skanda** | **Frontend & Web3 Integration Engineer** | React 19 + Vite + Tailwind CSS Web3 DApp, RainbowKit / Wagmi / Viem wallet connectivity, browser Web Crypto SHA-256 media hashing, Landlord & Tenant portals. |
| **Shreyash** | **Tokenomics, Testnet Ops & Deliverables Lead** | `TenantReputationNFT.sol` (Soulbound ERC-721 token with dynamic on-chain SVG metadata), `BondYieldVault.sol` (5% APY yield vault), simulation scripts, and academic documentation. |

---

## 🏗️ Architectural Flow & State Lifecycle

```mermaid
graph TD
    A[1. Landlord Creates Lease] -->|Records SHA-256 Walkthrough Hash| B[Created Status]
    B -->|2. Tenant Signs & Locks ETH Deposit via Chainlink Oracle| C[Active Status]
    C -->|3. Escrow Deposited to BondYieldVault| D[Earning 5% APY Yield]
    C -->|4. Monthly Rent Paid on Time| E[Fidelity Credit Counter Increments]
    C -->|5. Tenant Initiates Move-Out| F[MoveOutPending Status]
    F -->|6a. Landlord Approves Full Refund| G[Settled: Principal + Accrued Yield Disbursed + Soulbound NFT Minted]
    F -->|6b. Landlord Inactive for 7 Days / 120s Demo| H[Chainlink Automation Keeper Triggers Auto-Refund + SBT Minted]
    F -->|6c. Landlord Claims Deduction with Photo Proof| I[Disputed: Contract Holds Dispute for Arbitration / Settlement]
```

---

## ⚡ Key Protocol Innovations

### 1. Cryptographic Condition Non-Repudiation (SHA-256)
Walkthrough inspection videos and checklists are hashed client-side in the browser using the EVM-aligned **Web Crypto API** (`crypto.subtle.digest('SHA-256')`). Only the 32-byte digest is committed to the blockchain, providing tamper-proof evidence for pennies while heavy media stays off-chain.

### 2. Real-Time Dynamic Oracle Peg (Chainlink ETH/USD)
Agreements are negotiated in stable USD terms (e.g., $1,500 security deposit, $500/month rent). When executing transactions, `BondFlow.sol` queries the **Chainlink ETH/USD Aggregator** (`0x694AA176...`) in real-time to compute the exact required `msg.value` in wei, complete with configurable slippage cushions.

### 3. Anti-Ghosting Time-Lock (Chainlink Automation)
When a tenant moves out, a 7-day dispute countdown begins (configurable to 120 seconds in demo mode). If the landlord fails to inspect or claim damages within this window, Chainlink Automation triggers `performUpkeep()`, automatically disbursing 100% of the deposit back to the tenant.

### 4. Capital Efficiency via DeFi Yield Accrual (`BondYieldVault.sol`)
Rather than remaining idle in a custodial account, escrowed funds are routed to a yield vault generating a simulated **5.0% APY**. On clean checkout, the tenant receives both their original deposit principal and the accumulated interest.

### 5. Soulbound On-Chain Credit Scoring (`TenantReputationNFT.sol`)
Tenants build verified, portable credit history. Clean checkouts award a non-transferable **Soulbound Token (SBT)** featuring dynamic on-chain SVG graphics and credit tiers:
* 🥈 **Silver Tier:** 1 successful clean tenancy completion.
* 🥇 **Gold Tier:** 3+ on-time monthly rent payments.
* 💎 **Platinum Tier:** 6+ on-time monthly rent payments (flawless rental record).

---

## 📁 Repository Directory Structure

```
BondFlow/
├── .github/workflows/          # GitHub Actions CI workflow (Build, Fmt, Tests)
├── abi/                        # Clean exported JSON ABIs for frontend integration
├── docs/                       # Comprehensive evaluation & presentation documentation
│   ├── TECHNICAL_REPORT.md     # Full technical specification & threat model
│   ├── PRESENTATION_DECK.md    # 12-slide course evaluation deck
│   ├── DEMO_WALKTHROUGH_SCRIPT.md # 3-minute video presentation script
│   ├── VIVA_DEFENSE_PREP.md    # Evaluator Q&A and defense cheat sheet
│   ├── SECURITY_AUDIT_REPORT.md# 45-test security audit analysis
│   └── GAS_OPTIMIZATION_REPORT.md # Struct packing & SSTORE analysis
├── script/                     # Foundry deployment & simulation runners
│   ├── DeployBondFlow.s.sol    # Core protocol deployment
│   ├── DeployCompleteSuite.s.sol # Complete suite deployment & permission wiring
│   ├── SimulateKeeperUpkeep.s.sol # Chainlink keeper execution runner
│   └── SimulateOracleMovements.s.sol # Bear/Bull market oracle shift simulator
├── src/                        # Smart Contracts & Frontend DApp
│   ├── BondFlow.sol            # Core escrow protocol state machine
│   ├── TenantReputationNFT.sol # Soulbound reputation badge token (ERC-721)
│   ├── BondYieldVault.sol      # Escrow yield accumulator (5% APY)
│   ├── components/             # React DApp components (Landlord, Tenant, Reputation)
│   ├── App.jsx                 # Main Web3 frontend application shell
│   └── web3Config.js           # RainbowKit / Wagmi / Viem network configuration
├── test/                       # 101 Foundry Tests across 7 suites
│   ├── BondFlow.t.sol          # 27 Core state & lifecycle tests
│   ├── BondFlowAudit.t.sol     # 45 Security & access control tests
│   ├── TenantReputationNFT.t.sol # 10 Soulbound token tests
│   ├── BondYieldVault.t.sol    # 10 Yield accumulator tests
│   ├── GhostingScenarios.t.sol # 4 Chainlink keeper anti-ghosting tests
│   ├── OraclePriceSimulations.t.sol # 4 Dynamic oracle shift tests
│   └── BondFlowSepoliaForkTest.t.sol # 1 Live Sepolia Chainlink price feed test
├── foundry.toml                # Foundry build, compiler & gas configuration
├── package.json                # Frontend dependencies (React 19, Wagmi, Vite)
├── run-local.ps1               # One-click local launch script
└── vite.config.js              # Vite dev server configuration (Port 3000)
```

---

## 🚀 Quickstart Guide

### Option 1: One-Click Launch (Recommended)

Run the automated launcher in PowerShell:
```powershell
.\run-local.ps1
```
This script starts the local Anvil node in the background, deploys all 4 smart contracts with pre-configured access permissions, and launches the Web3 frontend DApp at **`http://localhost:3000`**.

---

### Option 2: Step-by-Step Manual Launch

#### Step 1: Start the Local Anvil Node
```powershell
anvil
```

#### Step 2: Deploy Contracts to Anvil
```powershell
forge script script/DeployCompleteSuite.s.sol --broadcast --rpc-url http://127.0.0.1:8545
```

#### Step 3: Launch Frontend
```powershell
npm install
npm run dev
```
Open **`http://localhost:3000`** in your browser.

---

### 🦊 MetaMask Network Setup

* **Network Name:** `Anvil Local`
* **RPC URL:** `http://127.0.0.1:8545`
* **Chain ID:** `31337`
* **Currency Symbol:** `ETH`
* **Test Account Private Key (10,000 ETH preloaded):**
  ```text
  0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
  ```

---

## 🧪 Comprehensive Test Suite (101 / 101 Tests Passing)

```bash
# Run all 101 tests
forge test

# Run with full call traces
forge test -vvv

# Verify code formatting
forge fmt --check

# Check compiled contract bytecode sizes
forge build --sizes
```

### Test Suite Summary:
* ✅ **`BondFlowTest` (27/27 Passing):** Escrow custody, condition hash anchoring, multi-party signing, rent payments, dynamic timeouts, reentrancy guards.
* ✅ **`BondFlowAuditTest` (45/45 Passing):** Edge-case defenses, access control, zero-address validation, custom error emissions, boundary deadlines, multi-lease isolation.
* ✅ **`TenantReputationNFTTest` (10/10 Passing):** Soulbound non-transferability, dynamic on-chain SVG metadata generation, credit tier metrics.
* ✅ **`BondYieldVaultTest` (10/10 Passing):** 5% APY yield compounding, demo yields, principal capital preservation floor.
* ✅ **`GhostingScenariosTest` (4/4 Passing):** Chainlink automation keeper triggers, manual emergency fallbacks, batch auto-refunds.
* ✅ **`OraclePriceSimulationsTest` (4/4 Passing):** Price shocks ($2,000 bear market to $4,500 bull market) and dynamic wei calculations.
* ✅ **`BondFlowSepoliaForkTest` (1/1 Passing):** Live Sepolia Chainlink price feed validation.

---

## 📑 Evaluation Deliverables & Documentation Hub

| Document | Path | Description |
| :--- | :--- | :--- |
| **Technical Specification & Report** | [`docs/TECHNICAL_REPORT.md`](file:///docs/TECHNICAL_REPORT.md) | Architectural diagrams, sequence flows, threat model, and gas profiling. |
| **Presentation Deck (12 Slides)** | [`docs/PRESENTATION_DECK.md`](file:///docs/PRESENTATION_DECK.md) | Course evaluation slide deck covering market problem, economics, and architecture. |
| **Demo Walkthrough Script** | [`docs/DEMO_WALKTHROUGH_SCRIPT.md`](file:///docs/DEMO_WALKTHROUGH_SCRIPT.md) | Storyboard and script for a 3-minute live demonstration. |
| **Viva Defense Preparation** | [`docs/VIVA_DEFENSE_PREP.md`](file:///docs/VIVA_DEFENSE_PREP.md) | Evaluator Q&A cheat sheet and technical rationale. |
| **Security Audit Report** | [`docs/SECURITY_AUDIT_REPORT.md`](file:///docs/SECURITY_AUDIT_REPORT.md) | Formal security audit defending rubric criteria, reentrancy, and custom errors. |
| **Gas Optimization Analysis** | [`docs/GAS_OPTIMIZATION_REPORT.md`](file:///docs/GAS_OPTIMIZATION_REPORT.md) | Tight struct packing, SSTORE reductions, and EVM gas profiling. |
| **Git Collaboration Workflow** | [`docs/GIT_WORKFLOW.md`](file:///docs/GIT_WORKFLOW.md) | Branch topology, conventional commits, and merge verification checkpoints. |

---

## ⚖️ Academic Rubric Mapping

| Evaluation Criteria | Weight | Implemented Deliverables | Test Coverage |
| :--- | :---: | :--- | :--- |
| **Solidity & Blockchain Concepts** | **25%** | Escrow state machine, multi-party signing, gas-packed structs, and Soulbound ERC-721 token. | 101/101 Tests Passing across 7 suites. |
| **Working Deployment + Oracles** | **25%** | Chainlink ETH/USD Price Feed + Chainlink Automation time-lock keeper on Sepolia. | Live Sepolia Price Feed + `GhostingScenariosTest`. |
| **Security, Access Control & Errors** | **15%** | OpenZeppelin `ReentrancyGuard`, role guards, custom errors, and audit defense suite. | 45 Audit Defense Tests (`BondFlowAuditTest`). |
| **FinTech Relevance & Presentation** | **20%** | Yield generation, credit underwriting, 12-slide presentation deck, and backup video script. | `docs/PRESENTATION_DECK.md` & `BondYieldVaultTest`. |
| **Collaboration, Git & Documentation** | **15%** | Git flow, feature branches, technical report, setup guide, and defense cheat sheet. | Conventional commits & `docs/TECHNICAL_REPORT.md`. |

---

## 📄 License
This project is licensed under the [MIT License](LICENSE).
