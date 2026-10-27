# BondFlow: Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol

**Subject:** Blockchain Engineering (FinTech Track)  
**Academic Alignment:** Problem Statement 7 (Multi-Sig Escrow & Settlement) & Problem Statement 8 (Decentralized Credit Scoring)  
**Team Members & Roles:**
* **Saket:** Lead Protocol & Security Architect (Core State Machine, Chainlink Oracles, Gas Optimization & Security Audit)
* **Skanda:** Frontend & Web3 Integration Engineer (Vite + React DApp, Browser Web Crypto SHA-256 Hasher, Wallet UI)
* **Shreyash:** Tokenomics, Testnet Ops & Deliverables Lead (Soulbound Token, Yield Vault, Testnet Ops, Documentation & Slide Deck)

---

## 1. Executive Summary

**BondFlow** is a decentralized tenancy protocol designed to eliminate the multi-billion dollar friction of arbitrary rental deposit deductions, landlord-tenant distrust, and idle locked capital. By synthesizing **cryptographic condition anchoring (SHA-256)**, **real-time oracle conversion (Chainlink ETH/USD)**, **anti-ghosting time-locks (Chainlink Automation)**, **DeFi capital efficiency (BondYieldVault)**, and **decentralized credit reputation (Soulbound ERC-721 NFTs)**, BondFlow creates a transparent, non-custodial rental financial layer.

```
+-----------------------------------------------------------------------------------+
|                                     BONDFLOW                                      |
+-----------------------------------------------------------------------------------+
|  1. Condition Non-Repudiation  -->  IPFS + SHA-256 Merkle / Metadata Digest       |
|  2. Trustless Escrow           -->  Smart Contract holds security deposit in ETH  |
|  3. Real-Time Oracles          -->  Chainlink Price Feed (USD/ETH) + Automation   |
|  4. Yield Generation           -->  Locked deposit earns yield in a mock vault    |
|  5. Decentralized Credit       -->  Soulbound Reputation Badges & Scoring Metric  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Smart Contract Architecture

The BondFlow protocol consists of three primary smart contracts interacting with Chainlink decentralized oracle infrastructure:

| Contract | Location | Primary Author | Purpose |
| :--- | :--- | :--- | :--- |
| **`BondFlow.sol`** | [`src/BondFlow.sol`](file:///src/BondFlow.sol) | Saket | Core escrow protocol, 5-stage state machine, dynamic Chainlink ETH/USD conversion, anti-ghosting time-locks, and arbitration settlement. |
| **`TenantReputationNFT.sol`** | [`src/TenantReputationNFT.sol`](file:///src/TenantReputationNFT.sol) | Shreyash | Soulbound (non-transferable) ERC-721 token awarding Silver, Gold, and Platinum credit tiers with dynamic on-chain SVG metadata. |
| **`BondYieldVault.sol`** | [`src/BondYieldVault.sol`](file:///src/BondYieldVault.sol) | Shreyash | Escrow yield accumulation vault simulating a 5.0% APY lending pool with demo yield boosts and principal loss-prevention floors. |
| **`AggregatorV3Interface.sol`** | [`src/interfaces/AggregatorV3Interface.sol`](file:///src/interfaces/AggregatorV3Interface.sol) | Chainlink / Saket | Interface for Chainlink decentralized price feeds. |
| **`AutomationCompatibleInterface.sol`** | [`src/interfaces/AutomationCompatibleInterface.sol`](file:///src/interfaces/AutomationCompatibleInterface.sol) | Chainlink / Saket | Interface for Chainlink Automation (`checkUpkeep` & `performUpkeep`). |

### State Machine Lifecycle
$$\text{Created} \longrightarrow \text{Active} \longrightarrow \text{MoveOutPending} \longrightarrow \begin{cases} \text{Settled} & \text{(Full refund or mutually resolved)} \\ \text{Disputed} & \text{(Landlord claims itemized damage)} \end{cases}$$

---

## 3. Protocol Key Innovations

1. **Condition Non-Repudiation (SHA-256 Cryptographic Fingerprint):**
   * Before lease activation, walkthrough video recordings and inventory checklists are hashed in the browser using the Web Crypto API (`crypto.subtle.digest('SHA-256')`).
   * The 32-byte digest is anchored on-chain for mere pennies, ensuring non-repudiation while heavy media remains off-chain.
2. **Oracle-Powered Dynamic Escrow:**
   * Agreements are denominated in stable terms (e.g., $1,500 deposit, $500 monthly rent).
   * Chainlink ETH/USD price feeds dynamically calculate exact required `msg.value` in wei at transaction execution time.
3. **Anti-Ghosting Time-Lock (Chainlink Automation):**
   * Upon tenant move-out, a 7-day dispute window starts (configurable to 120 seconds in demo mode).
   * If the landlord remains inactive, Chainlink Automation executes `performUpkeep()` to auto-refund 100% of the deposit to the tenant.
4. **Capital Efficiency (DeFi Yield Vault):**
   * Escrowed deposits are routed to `BondYieldVault.sol`, generating 5.0% simulated annual interest.
   * On clean exit, the tenant receives both principal and accrued interest.
5. **Soulbound On-Chain Credit Scoring:**
   * On-time rent payments increment the tenant's on-chain fidelity score.
   * Clean checkouts mint a non-transferable Soulbound Token (SBT) displaying credit metrics, allowing good tenants to negotiate lower deposits on future leases.

---

## 4. Contract Addresses & Network Deployments

### Ethereum Sepolia Testnet
* **Chainlink ETH/USD Aggregator:** `0x694AA1769357215DE4FAC081bf1f309aDC325306`
* **Chainlink Automation Registry:** Configured for `performUpkeep(uint256 leaseId)`
* **BondFlow Core Protocol:** `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
* **TenantReputationNFT (SBT):** `0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0`
* **BondYieldVault:** `0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9`

---

## 5. Local Setup, Compilation & Testing Instructions

### Prerequisites
* [Foundry](https://book.getfoundry.sh/) (`forge`, `anvil`, `cast`)
* Node.js v18+ and Git

### Installation
```bash
# Clone the repository
git clone https://github.com/SaketM-18/BondFlow.git
cd BondFlow

# Initialize submodules (forge-std, openzeppelin-contracts)
git submodule update --init --recursive

# Install Frontend dependencies
npm install
```

### Build & Format
```bash
# Build contracts
forge build

# Check formatting
forge fmt --check
```

### Running the Test Suite (101 Passing Tests)
```bash
# Run all 101 tests across 7 test suites
forge test

# Run tests with detailed traces
forge test -vvv

# Run individual test suites
forge test --match-contract BondFlowTest             # 27 Core state & lifecycle tests
forge test --match-contract BondFlowAuditTest        # 45 Security & access control tests
forge test --match-contract TenantReputationNFTTest  # 10 Soulbound token tests
forge test --match-contract BondYieldVaultTest       # 10 Yield accumulator tests
forge test --match-contract GhostingScenariosTest    # 4 Automated anti-ghosting tests
forge test --match-contract OraclePriceSimulationsTest # 4 Dynamic oracle price shift tests
```

### Running Oracle & Deployment Scripts
```bash
# Simulate Chainlink ETH price movements ($2,000, $3,500, $4,500)
forge script script/SimulateOracleMovements.s.sol

# Simulate full protocol suite deployment
forge script script/DeployCompleteSuite.s.sol

# Simulate Chainlink Keeper upkeep trigger
forge script script/SimulateKeeperUpkeep.s.sol
```

---

## 6. Frontend DApp (React + Vite + RainbowKit)

The frontend is built with:
- React 19
- Vite
- Tailwind CSS
- Wagmi & Viem
- RainbowKit

### Configure Environment
Create a `.env` file in the project root:
```env
VITE_WALLETCONNECT_PROJECT_ID=your_project_id
```

### Run Frontend Development Server
```bash
npm run dev
```

### Build Frontend for Production
```bash
npm run build
```

---

## 7. Project Documentation & Deliverables

* [`docs/TECHNICAL_REPORT.md`](file:///docs/TECHNICAL_REPORT.md): Complete Technical Specification, Sequence Diagrams, Threat Model, and Gas Profiling Report.
* [`docs/PRESENTATION_DECK.md`](file:///docs/PRESENTATION_DECK.md): 12-Slide Evaluation Presentation Deck with FinTech relevance, market problem, and architecture.
* [`docs/DEMO_WALKTHROUGH_SCRIPT.md`](file:///docs/DEMO_WALKTHROUGH_SCRIPT.md): Step-by-step 3-minute video recording storyboard and demonstration script.
* [`docs/VIVA_DEFENSE_PREP.md`](file:///docs/VIVA_DEFENSE_PREP.md): Comprehensive Viva defense cheat sheet with evaluator Q&A and technical rationale.
* [`docs/GAS_OPTIMIZATION_REPORT.md`](file:///docs/GAS_OPTIMIZATION_REPORT.md): Struct packing and SSTORE gas optimization analysis.
* [`docs/SECURITY_AUDIT_REPORT.md`](file:///docs/SECURITY_AUDIT_REPORT.md): 45-test security defense audit report and Slither verification.
* [`docs/GIT_WORKFLOW.md`](file:///docs/GIT_WORKFLOW.md): Team branch topology, conventional commit guidelines, and sync checkpoints.

---

## 8. Course Evaluation Rubric Mapping

| Evaluation Criteria | Weight | Implemented Deliverables | Verified Test Coverage |
| :--- | :---: | :--- | :--- |
| **Solidity & Blockchain Concepts** | **25%** | Escrow state machine, multi-party signing, gas-packed structs, and Soulbound ERC-721 token. | 101/101 Tests Passing across 7 suites. |
| **Working Deployment + Oracles** | **25%** | Chainlink ETH/USD Price Feed + Chainlink Automation time-lock keeper on Sepolia. | Live Sepolia Price Feed + `GhostingScenariosTest`. |
| **Security, Access Control & Errors** | **15%** | OpenZeppelin `ReentrancyGuard`, role guards, custom errors, and audit defense suite. | 45 Audit Defense Tests (`BondFlowAuditTest`). |
| **FinTech Relevance & Presentation** | **20%** | Yield generation, credit underwriting, 12-slide presentation deck, and backup video script. | `docs/PRESENTATION_DECK.md` & `BondYieldVaultTest`. |
| **Collaboration, Git & Documentation** | **15%** | Git flow, feature branches, technical report, setup guide, and defense cheat sheet. | Conventional commits & `docs/TECHNICAL_REPORT.md`. |
