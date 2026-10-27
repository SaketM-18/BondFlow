# BondFlow: 5-Day Sprint Plan & Execution Roadmap

**Project Title:** BondFlow (Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol)  
**Subject:** Blockchain (FinTech Track)  
**Duration:** 5 Days  
**Team Members:** Saket (Lead Protocol & Security Architect), Skanda (Frontend & Web3 Integration Engineer), Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)  
**Document Purpose:** Detailed day-by-day sprint plan, task allocation, dependency mapping, and rubric alignment.

---

## 1. Project Evaluation & Strategic Review

### 1.1 Problem Statement & Solution Assessment
* **Real-World Impact:** Addresses a universal $100B+ market friction—arbitrary rental deposit deductions, tenant-landlord distrust, and idle locked capital.
* **Academic & Rubric Fit:** Synthesizes **Problem Statement 7 (Multi-Sig Escrow & Settlement)** and **Problem Statement 8 (Decentralized Credit Scoring)** from the course workbook.
* **Decentralized Storage Prudence:** Media remains off-chain (IPFS/local client), while only cryptographic hashes (SHA-256) and state proofs are anchored on-chain.

### 1.2 Evaluation Rubric Mapping

| Evaluation Criteria | Weight | Team Focus & Deliverables | Primary Owner |
| :--- | :---: | :--- | :--- |
| **Solidity & Blockchain Concepts** | **25%** | Escrow state machine, multi-party signing, gas-efficient design, and ERC-721 Soulbound logic. | Saket / Shreyash |
| **Working Deployment + Oracles** | **25%** | Chainlink ETH/USD Price Feed + Chainlink Automation (time-lock keeper) deployed on Sepolia. | Saket / Shreyash |
| **Security, Access Control & Errors** | **15%** | `ReentrancyGuard`, role checks (`onlyLandlord`, `onlyTenant`), custom errors, Slither report. | Saket |
| **FinTech Relevance & Presentation** | **20%** | Escrow economics, yield generation, credit underwriting, polished slide deck & live demo. | Shreyash / All |
| **Collaboration, Git & Documentation** | **15%** | Clean branch workflow, structured commits, technical report, and setup guide. | All |

---

## 2. Team Roles & Complexity Allocation

* **Saket (Lead Protocol & Security Architect — Advanced / High Complexity):**
  * Core state machine and escrow protocol (`BondFlow.sol`).
  * Chainlink Price Feed oracle math and Chainlink Automation (`checkUpkeep` / `performUpkeep`).
  * Custom errors, reentrancy guards, checks-effects-interactions, and gas optimization.
  * Foundry/Hardhat integration tests and security auditing.
* **Skanda (Frontend & Web3 Integration Engineer — Medium-High Complexity):**
  * Vite + React + Tailwind CSS Web3 application.
  * Client-side Web Crypto API SHA-256 hashing for walkthrough media/checklists.
  * Web3 wallet hooks (MetaMask / Wagmi / Viem / Ethers) for contract state read/writes.
  * Interactive Landlord & Tenant dashboards, dispute countdown timers, and event listeners.
* **Shreyash (Tokenomics, Testnet Ops, Technical Documentation & Evaluation Lead):**
  * Soulbound Token contract (`TenantReputationNFT.sol`) and Mock Yield Vault (`BondYieldVault.sol`).
  * Local Anvil/Hardhat node management and Sepolia testnet deployment/verification.
  * Technical Report (Architecture diagrams, threat model, gas benchmarks).
  * Final Presentation deck (10–12 slides) and backup demo video recording.

---

## 3. Five-Day Day-by-Day Sprint Schedule

```mermaid
gantt
    title BondFlow 5-Day Sprint Schedule
    dateFormat  YYYY-MM-DD
    axisFormat  Day %d
    section Saket (Core Protocol & Math)
    Repo Setup & Core State Machine        :done,    des1, 2026-10-26, 1d
    Chainlink Oracles & Time-Lock Logic    :active,  des2, 2026-10-27, 1d
    Vault Integration & Edge-Case Tests    :         des3, 2026-10-28, 1d
    Sepolia Deployment & Gas Profiling     :         des4, 2026-10-29, 1d
    Audit Defense & Dry-Run Readiness      :         des5, 2026-10-30, 1d
    section Skanda (Frontend & Web3)
    Vite + Tailwind & Wallet Connection    :done,    fe1,  2026-10-26, 1d
    Client-side SHA-256 Hasher & Forms     :active,  fe2,  2026-10-27, 1d
    Contract Hooks (Deposit/Rent Payment)  :         fe3,  2026-10-28, 1d
    Move-out, Refund & Timeout Actions     :         fe4,  2026-10-29, 1d
    UI Polish, Error Handling & Packaging  :         fe5,  2026-10-30, 1d
    section Shreyash (NFT, Ops & Docs)
    Git Branching & Soulbound NFT          :done,    ops1, 2026-10-26, 1d
    Mock Yield Vault & Test Fixtures       :active,  ops2, 2026-10-27, 1d
    Local Node Orchestration & Report      :         ops3, 2026-10-28, 1d
    Sepolia Verification & README          :         ops4, 2026-10-29, 1d
    Slide Deck, Demo Video & Rehearsal     :         ops5, 2026-10-30, 1d
```

---

### Day 1: Architecture Inception, Environment & Baseline Contracts

#### Daily Objectives
Establish unified development environments, initialize the Git repository with workflow policies, scaffold core contracts, and launch the Web3 frontend shell.

#### Task Breakdown
* **Saket (Lead Protocol):**
  * Scaffold Foundry / Hardhat environment with OpenZeppelin library dependencies.
  * Author initial `BondFlow.sol` containing state machine:
    `enum LeaseStatus { Created, Active, MoveOutPending, Settled, Disputed }`.
  * Write `createLease(address tenant, uint256 rentUSD, uint256 depositUSD, bytes32 conditionHash)` and `signAndDeposit(uint256 leaseId)` with role guards and escrow balance mapping.
  * Write foundational Foundry/Hardhat unit tests for deposit custody and state progression.
* **Skanda (Frontend):**
  * Initialize Vite + React + Tailwind CSS project repository.
  * Configure Web3 provider connection (Wagmi / RainbowKit / Ethers).
  * Implement wallet connection button, balance indicator, and network modal.
  * Scaffold route views: Navigation header, Landlord Portal, Tenant Portal, Reputation Showcase.
* **Shreyash (Tokenomics & Ops):**
  * Configure GitHub repository with branch rules (`main`, `dev`, feature branches).
  * Write `TenantReputationNFT.sol` using OpenZeppelin ERC-721 base where `transferFrom` and `safeTransferFrom` unconditionally revert (Soulbound token).
  * Add access restriction granting mint privileges solely to the `BondFlow` escrow contract.
  * Deliver unit test demonstrating transfer rejection and successful minting by owner.

#### Daily Checkpoint (Sync 1)
* Verify all 3 local nodes compile without errors.
* Pull request review: Merge Day 1 contracts and frontend shell into `dev`.

---

### Day 2: Dynamic Oracles, Anti-Ghosting Logic & Client-Side Hasher

#### Daily Objectives
Implement real-time USD/ETH pricing via Chainlink, integrate Chainlink Automation time-locks, and construct browser-based cryptographic hashing.

#### Task Breakdown
* **Saket (Lead Protocol):**
  * Implement Chainlink `AggregatorV3Interface` integration in `BondFlow.sol` to fetch live ETH/USD prices and dynamically compute required `msg.value` in `wei`.
  * Incorporate stale-data sanity checks (`updatedAt`, `roundId`) into oracle reads.
  * Implement Chainlink Automation interface (`checkUpkeep` and `performUpkeep`) for dispute window expiration.
  * Code `payMonthlyRent(uint256 leaseId)` with on-time payment counter tracking.
* **Skanda (Frontend):**
  * Implement client-side SHA-256 media hasher using browser Web Crypto API (`crypto.subtle.digest('SHA-256')`).
  * Build Landlord Lease Creation Form: Tenant Address, Rent in USD, Deposit in USD, and Video Walkthrough drag-and-drop file input.
  * Build real-time currency conversion widget in UI displaying dynamic ETH equivalents.
* **Shreyash (Tokenomics & Ops):**
  * Implement `BondYieldVault.sol` (simplified interest accumulator) to simulate yield on escrowed deposits.
  * Create mock Oracle scripts simulating diverse ETH price movements ($2,000, $3,500).
  * Build test fixtures for automated landlord ghosting scenarios.

#### Daily Checkpoint (Sync 2)
* Confirm frontend-generated SHA-256 hash matches format accepted by `BondFlow.sol`.
* Verify Chainlink oracle conversion math in Foundry test suite.

---

### Day 3: Settlement Flows, Smart Contract Wiring & Local Integration

#### Daily Objectives
Complete the full checkout and dispute lifecycle, bind frontend UI to smart contracts, and test complete end-to-end user flows on a local Anvil node.

#### Task Breakdown
* **Saket (Lead Protocol):**
  * Implement move-out lifecycle: `initiateMoveOut()`, `approveFullRefund()`, `claimDeduction()`, and `resolveDispute()`.
  * Wire `approveFullRefund()` to trigger Soulbound NFT minting via `TenantReputationNFT.sol` and release accrued yield.
  * Apply `nonReentrant` modifier (OpenZeppelin) and enforce Checks-Effects-Interactions pattern across all ETH disbursements.
  * Add configurable dispute timeout variable (default: 7 days, demo mode: 120 seconds).
* **Skanda (Frontend):**
  * Import compiled contract ABIs into frontend.
  * Wire "Create Lease" button to `BondFlow.createLease()`.
  * Wire "Sign & Deposit" button to `BondFlow.signAndDeposit()` with live `msg.value`.
  * Wire "Pay Rent" button to `BondFlow.payMonthlyRent()`.
  * Add user notification toasts for transaction broadcast, confirmation, and error states.
* **Shreyash (Tokenomics & Ops):**
  * Run local Anvil/Hardhat chain and deploy the complete contract suite (`BondFlow`, `TenantReputationNFT`, `BondYieldVault`, `MockV3Aggregator`).
  * Run Slither static analyzer and resolve any high/medium warnings.
  * Draft Technical Report Section 1 (System Architecture & Sequence Diagram) and Section 2 (Threat Model & Security Patterns).

#### Daily Checkpoint (Sync 3)
* Team executes a complete Happy Path on local node: Landlord creates lease $\rightarrow$ Tenant signs & deposits $\rightarrow$ Tenant pays rent $\rightarrow$ Move-out initiated $\rightarrow$ Full refund released $\rightarrow$ Soulbound NFT minted.

---

### Day 4: Sepolia Testnet Deployment, Move-Out UI & Automated Dispute Flow

#### Daily Objectives
Deploy verified contracts to Ethereum Sepolia testnet, finalize dispute and anti-ghosting user interfaces, and assemble technical documentation.

#### Task Breakdown
* **Saket (Lead Protocol):**
  * Deploy contracts to Sepolia using official Sepolia Chainlink Price Feed: `0x694AA1769357215DE4FAC081bf1f309aDC325306`.
  * Verify contract source code on Etherscan/Sepolia.
  * Implement emergency fallback call allowing manual execution of `performUpkeep()` if testnet Chainlink keeper nodes stall.
  * Execute gas benchmark profiling (struct packing, custom error gas savings).
* **Skanda (Frontend):**
  * Build Tenant "Initiate Move-Out" view.
  * Build Landlord "Inspect & Refund" view (options: 1-click full refund vs itemized claim submission with damage photo hash).
  * Build Anti-Ghosting Countdown component displaying active time remaining before auto-refund.
  * Build Soulbound Reputation Showcase tab fetching on-chain token balance and metadata.
* **Shreyash (Tokenomics & Ops):**
  * Register testnet upkeep on Chainlink Automation Registry or configure local keeper trigger.
  * Write Technical Report Section 3 (Gas Profiling, Yield Mechanics, and Rubric Compliance).
  * Write `README.md` detailing repository setup, contract addresses, local build commands, and testing instructions.

#### Daily Checkpoint (Sync 4)
* Verify live Sepolia transaction hashes on Etherscan for all primary user actions.
* Confirm Soulbound NFT correctly renders in tenant's wallet interface.

---

### Day 5: Hardening, Presentation Deck, Backup Video & Viva Defense Prep

#### Daily Objectives
Code freeze, multi-wallet stress testing, slide deck completion, backup demo video capture, and mock presentation rehearsal.

#### Task Breakdown
* **Saket (Lead Protocol):**
  * Enforce strict Git code freeze; tag release `v1.0.0`.
  * Final audit review against rubric items (custom errors, reentrancy guards, event emissions).
  * Prepare technical defense on: Reentrancy protection, oracle latency/stale price handling, gas efficiency, and multi-contract authorization.
* **Skanda (Frontend):**
  * UI polish: Empty state cards, network check (alerts user if not connected to Sepolia or local node), account switch responsiveness.
  * Host live demo frontend on Vercel / Netlify or verify zero-error local build (`pnpm build && pnpm preview`).
* **Shreyash (Tokenomics & Ops):**
  * Finalize 10–12 slide presentation deck highlighting FinTech relevance, market problem, architecture, smart contract security, and live demo.
  * Record a flawless 3-minute high-definition backup screen capture demonstrating:
    1. Condition hashing & deposit lock.
    2. Monthly rent payment & credit counter increment.
    3. Time-lock auto-refund execution & Soulbound NFT minting.
  * Conduct a 15-minute mock presentation rehearsal with team role assignments.

#### Daily Checkpoint (Sync 5)
* Complete team dry-run presentation. Verify all deliverables (Repo, Report, Deck, Video) are finalized.

---

## 4. Viva / Evaluation Defense Cheat Sheet

### Common Evaluator Questions & Answers

#### Q1: "Why use ETH instead of a stablecoin for rental deposits?"
* **Answer (Saket):** "In our prototype, we utilize Chainlink Price Feeds to peg the contractual agreement to USD while settling in ETH to demonstrate real-time dynamic oracle computation. In a commercial deployment, the vault would escrow USD stablecoins (such as USDC) to eliminate currency volatility risk, or employ an overcollateralization model."

#### Q2: "Why can't landlords just upload videos directly to the smart contract?"
* **Answer (Skanda):** "Storing 1 GB of video data on Ethereum mainnet would cost millions of dollars in gas and cause blockchain bloat. BondFlow utilizes client-side SHA-256 hashing via the Web Crypto API. The hash acts as an unalterable cryptographic fingerprint stored on-chain for mere pennies, ensuring non-repudiation while media remains safely off-chain."

#### Q3: "What prevents a malicious tenant from transferring their good reputation token to someone else?"
* **Answer (Shreyash):** "Our `TenantReputationNFT` implements the Soulbound Token (SBT) standard. The `transferFrom` and `safeTransferFrom` functions are overridden to revert unconditionally, binding the credit credential permanently to the recipient's decentralized identifier (DID/wallet address)."

#### Q4: "How does the contract defend against reentrancy attacks during deposit refunds?"
* **Answer (Saket):** "We implement two defense layers: First, OpenZeppelin's `ReentrancyGuard` with the `nonReentrant` modifier. Second, strict adherence to the Checks-Effects-Interactions pattern—we set the lease status to `Settled` and zero out the escrow balance in storage *before* transferring any ETH to the tenant."

---

## 5. Daily Time Allocation Guide

```
+-------------------------------------------------------------+
| Typical Sprint Day Schedule (4 - 6 Hours Total)             |
+-------------------------------------------------------------+
| 09:00 - 09:30 | Morning Standup & Task Assignment           |
| 09:30 - 13:00 | Core Deep Work Block (Contracts / UI / Ops) |
| 14:00 - 16:30 | Integration, Unit Testing & Documentation   |
| 16:30 - 17:00 | Daily Git Merge & Cross-Testing Checkpoint  |
+-------------------------------------------------------------+
```
