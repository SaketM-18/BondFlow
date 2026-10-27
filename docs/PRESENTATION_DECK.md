# BondFlow: Presentation Slide Deck (12 Slides)

**Course:** Blockchain & Smart Contract Engineering (FinTech Track)  
**Project Title:** BondFlow — Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol  
**Slide Deck Lead:** Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)  
**Presenters:** Saket (Lead Protocol), Skanda (Frontend), Shreyash (Ops & Tokenomics)

---

### Slide 1: Title & Team Roles
* **Title:** BondFlow: Decentralized Rental Bond Escrow & On-Chain Credit Protocol
* **Subtitle:** Solving Arbitrary Deposit Deductions, Landlord Ghosting & Idle Capital via Web3
* **Team Members & Focus Areas:**
  * **Saket (Lead Protocol Architect):** Escrow State Machine, Chainlink Price Feeds & Automation, Gas Optimization & Security Audit
  * **Skanda (Frontend & Web3 Engineer):** React DApp, Browser Web Crypto SHA-256 Hasher, Dynamic Currency Converter & UI/UX
  * **Shreyash (Tokenomics, Ops & Deliverables Lead):** Soulbound Reputation Token (SBT), Yield Accumulator Vault, Presentation & Viva Defense

---

### Slide 2: The $100B Market Friction
* **The Problem:**
  * **Arbitrary Bond Deductions:** Over $100 Billion globally locked in residential rental deposits. Millions of tenants face unjustified, unilateral deductions upon exit with zero recourse.
  * **Landlord Ghosting:** Landlords routinely delay security deposit returns for weeks or months, holding tenant capital hostage.
  * **Capital Inefficiency:** Escrowed deposits sit in zero-interest bank accounts, losing purchasing power to inflation.
  * **Zero Credit Portability:** Tenants paying rent punctually for years receive zero credit history benefit from traditional credit bureaus (CIBIL/Experian).

---

### Slide 3: The BondFlow Solution
* **Architectural Pillars:**
  1. **Condition Non-Repudiation:** Client-side SHA-256 hashing anchors walkthrough videos and checklists on-chain before lease activation.
  2. **Oracle-Powered Dynamic Escrow:** Leases are pegged to USD while settling dynamically in ETH via Chainlink Price Feeds.
  3. **Anti-Ghosting Time-Locks:** Chainlink Automation triggers automated 100% refunds if landlords remain unresponsive during move-out.
  4. **DeFi Yield Layer:** Deposits earn a simulated 5.0% APY in `BondYieldVault.sol` while locked in custody.
  5. **Soulbound Credit Credentials:** Clean exits award non-transferable ERC-721 SBT badges that establish portable rental reputation.

---

### Slide 4: Academic & Rubric Fit
* **Problem Statement 7 (Multi-Sig Escrow & Payment Gateway):**
  * Trustless funds custody with dual-party digital authorization (landlord creates terms, tenant signs and deposits).
  * Robust arbitration settlement: full mutual refund, itemized dispute deduction, or owner-mediated resolution.
* **Problem Statement 8 (Decentralized Credit Scoring):**
  * On-chain on-time vs late rent payment counter.
  * Soulbound reputation credentials minting Silver, Gold, and Platinum tiers tied to tenant wallet addresses.

---

### Slide 5: System Architecture & Component Interaction
* **Modular 3-Contract Ecosystem:**
  * `BondFlow.sol`: Master state machine (`Created -> Active -> MoveOutPending -> Settled / Disputed`).
  * `TenantReputationNFT.sol`: Non-transferable ERC-721 token with dynamic on-chain SVG metadata.
  * `BondYieldVault.sol`: Capital efficiency layer calculating time-weighted yield with demo boost options.
* **Chainlink Infrastructure Integration:**
  * `AggregatorV3Interface`: Real-time ETH/USD exchange rates with round freshness validations.
  * `AutomationCompatibleInterface`: Autonomous time-lock monitoring without centralized cron jobs.

---

### Slide 6: Cryptographic Condition Anchoring (SHA-256)
* **Why Blockchain Storage Prudence Matters:**
  * Storing 1 GB of video walkthroughs directly on Ethereum mainnet would cost millions of dollars in gas and clog node memory.
  * **BondFlow Innovation:** Client-side Web Crypto API (`crypto.subtle.digest('SHA-256')`) generates a 32-byte hash in milliseconds.
  * Both landlord and tenant digitally sign this unalterable digest. If damage is claimed later, exit photos are compared against the immutable baseline.

---

### Slide 7: Real-Time Dynamic Oracle Pricing
* **Chainlink ETH/USD Integration:**
  * Formula: $\text{Required Wei} = \frac{\text{USD Amount (8 Decimals)} \times 10^{18}}{\text{ETH Price (8 Decimals)}}$
  * Live volatility simulations demonstrate adaptive required deposits:
    * At \$3,000/ETH $\rightarrow$ \$1,500 deposit requires 0.5000 ETH
    * At \$2,000/ETH $\rightarrow$ \$1,500 deposit requires 0.7500 ETH
    * At \$3,500/ETH $\rightarrow$ \$1,500 deposit requires 0.4285 ETH
  * Built-in 2% slippage tolerance helper protects frontends against price movements between quote and transaction confirmation.

---

### Slide 8: Anti-Ghosting Time-Lock & Autonomous Settlement
* **The Ghosting Defense Mechanism:**
  * When tenant initiates move-out, a 7-day dispute window opens (120 seconds in demo mode).
  * `checkUpkeep()` constantly inspects pending move-out lease IDs.
  * If the landlord does not file an itemized claim before the deadline, Chainlink Automation executes `performUpkeep()`.
  * The contract auto-disburses a 100% refund plus accrued yield and mints a Soulbound Reputation NFT to the tenant.
  * Permissionless `manualEmergencyUpkeep()` guarantees tenant funds can never be locked forever even if keeper networks stall.

---

### Slide 9: Capital Efficiency & Bond Yield Mechanics
* **BondYieldVault Economics:**
  * Locked tenant capital is not idle; it generates simulated interest (5.0% APY).
  * **Demo Boost Guarantee:** 5% minimum yield floor ensures evaluation panels see non-zero interest payout during live 2-minute demos.
  * **Inviolable Principal Floor:** Yield disbursements are capped to the surplus reserve above total locked principal (`balance - totalPrincipalLocked`), guaranteeing tenant principal can never be diluted.

---

### Slide 10: Soulbound Reputation Credentials (SBT)
* **Decentralized Rental Underwriting:**
  * Non-transferability enforced by overriding OpenZeppelin ERC-721 `_update` hook to unconditionally revert on transfers.
  * Prevents credit reputation trading or Sybil impersonation.
  * Dynamic on-chain SVG generation: generates visual NFT badge rendering directly in MetaMask and Web3 wallets without external IPFS dependencies.
  * Tiers: **Silver** (1 clean lease), **Gold** (3+ on-time payments), **Platinum** (6+ on-time payments).

---

### Slide 11: Security Architecture & Audit Defense
* **Layered Defense Strategy:**
  * OpenZeppelin `ReentrancyGuard` on all ETH disbursement functions.
  * Strict Checks-Effects-Interactions: lease status marked `Settled` and balance zeroed out *before* external `.call`.
  * Comprehensive custom error hierarchy (12 errors) eliminating expensive string reverts.
  * Tightly packed storage structs saving **~220,000 gas** across 11 fewer `SSTORE` operations.
  * **101/101 passing Foundry tests** including 45 dedicated audit defense tests.

---

### Slide 12: Live Demonstration & Impact Summary
* **Live Demo Sequence:**
  1. Landlord creates lease with video walkthrough hash $\rightarrow$ Tenant signs & deposits with live Chainlink price conversion.
  2. Tenant pays monthly rent $\rightarrow$ On-time payment counter increments.
  3. Tenant initiates move-out $\rightarrow$ 120-second countdown runs $\rightarrow$ Auto-refund executes $\rightarrow$ Soulbound NFT minted.
* **FinTech & Web3 Impact:**
  * Transforms passive, contentious deposits into active, interest-bearing capital with alternative decentralized credit scoring.
* **Open for Questions & Defense.**
