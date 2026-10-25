# BondFlow: Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol

**Subject:** Blockchain (FinTech Track)  
**Project Title:** BondFlow  
**Subtitle:** Condition-Anchored Tenancy Bond Escrow with Oracle Settlement and On-Chain Credit Underwriting  
**Document Type:** Project Specification, Rubric Mapping & Implementation Plan  
**Target Delivery Window:** 3 Weeks  

---

## 1. Official Instructions & Evaluation Rubrics

The project requirements and guidelines are governed by the course workbook (`Mini Project.pdf`), evaluated under five specific criteria:

### 1.1 Course Evaluation Criteria

| Evaluation Criteria | Weight | What Evaluators Look For | How BondFlow Satisfies It |
| :--- | :---: | :--- | :--- |
| **Correct Use of Blockchain & Solidity Concepts** | **25%** | Robust state machines, clean data structures, gas efficiency, token/escrow standards, event emissions. | Dedicated escrow contract (`BondFlow.sol`), multi-party signing, state machine (`Created` $\rightarrow$ `Active` $\rightarrow$ `MoveOutPending` $\rightarrow$ `Settled`), and ERC-721 Soulbound reputation tokens. |
| **Working Deployment + Real-Time Data Integration** | **25%** | Real-world oracles, live data feeds, automation, testnet deployment. | **Chainlink Price Feeds** for dynamic USD $\leftrightarrow$ ETH lease valuation and **Chainlink Automation** for time-locked dispute resolution. |
| **Security, Access Control & Error Handling** | **15%** | Reentrancy protection, strict access modifiers, custom errors, edge-case coverage. | OpenZeppelin `ReentrancyGuard`, role-based access (`onlyLandlord`, `onlyTenant`), checks-effects-interactions pattern, and comprehensive test suites. |
| **FinTech Relevance & Presentation Quality** | **20%** | Clear financial utility (payments, escrow, credit, yield, capital efficiency), live demonstration. | Solves the $100B+ locked rental bond problem, escrow interest yields, and portable decentralized tenant underwriting. |
| **Collaboration, Git Workflow & Documentation** | **15%** | Clean Git commit history, clear architecture diagrams, reproducible tests, well-structured README. | Structured repository, GitHub branch workflows, complete API documentation, and automated tests. |

### 1.2 Official Deliverables
1. **GitHub Repository:** Clean code, setup instructions, unit tests, and CI.
2. **Working Demo:** Live deployment on local testnet (Anvil/Hardhat) or Ethereum Sepolia testnet with frontend interaction.
3. **Short Technical Report:** Architecture, threat model, gas analysis, and financial implications.
4. **Project Presentation:** Problem-solution presentation highlighting FinTech and blockchain synergy.

---

## 2. Problem Statement

### 2.1 The Real-World Rental Dilemma
In traditional tenancy agreements, the relationship between landlords and renters suffers from systemic friction:
1. **Move-in vs. Move-out Condition Disputes:** Landlords and tenants often sign paper agreements with vague clauses (e.g., *"two fans, two geysers in working condition"*). When vacating, arguments erupt over pre-existing defects vs. new damage. Both parties lack non-repudiable proof of the apartment's initial state.
2. **Arbitrary Deposit Deductions & Landlord Ghosting:** Landlords hold total custody of the security deposit in private bank accounts. Many delay refunds for months or deduct unjustified amounts without recourse.
3. **Dead Capital & Zero Yield:** Globally, tens of billions of dollars in rental deposits sit idle in zero-interest bank accounts, losing value to inflation while providing no return to tenants.
4. **Lack of Portable Rental Credit:** Tenants who pay rent punctually for years receive zero credit history benefit. Traditional credit bureaus (CIBIL, Experian) rarely capture rental payment fidelity, penalizing young and underbanked renters.

### 2.2 Why Existing Web2 Solutions Fail
* Centralized portals (e.g., property management apps) can alter databases and rely on trust in an intermediary.
* Video recordings stored on local drives or cloud folders lack **cryptographic timestamping and mutual digital sign-off**, allowing either party to claim the media was modified or taken after move-in.

---

## 3. Our Solution: BondFlow

**BondFlow** is a decentralized tenancy protocol that combines **cryptographic non-repudiation**, **trustless bond escrow**, **oracle-driven dynamic pricing**, and **on-chain credit scoring**.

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

### 3.1 Key Innovations
1. **Condition-Anchored Non-Repudiation:**
   * Before lease activation, the landlord records a video walkthrough and inventories appliances (serial numbers, wattage, condition).
   * A cryptographic digest (SHA-256 hash / IPFS CID) is generated client-side and recorded on-chain.
   * Both landlord and tenant digitally sign this hash via their Web3 wallets. It forms an immutable, unalterable baseline.
2. **Oracle-Powered Smart Escrow:**
   * Leases are denominated in stable terms (e.g., $1,000 USD deposit, $500/month rent).
   * **Chainlink ETH/USD Price Feeds** dynamically calculate exact crypto amounts at transaction time.
3. **Anti-Ghosting Time-Lock (Chainlink Automation):**
   * Upon lease termination, if the landlord does not file an itemized damage claim within 7 days, Chainlink Automation triggers an automatic 100% refund to the tenant.
4. **Capital Efficiency (DeFi Yield Vault):**
   * While locked, deposit funds sit in an ERC-4626 yield-bearing vault. Upon clean exit, the tenant receives their principal back plus accrued interest.
5. **On-Chain Tenant Credit Registry:**
   * Every on-time monthly payment increases the tenant's on-chain score.
   * Clean checkouts mint a non-transferable **Soulbound Token (SBT)**, allowing good tenants to negotiate lower deposits on future leases.

---

## 4. System Architecture & Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor L as Landlord
    actor T as Tenant
    participant IPFS as IPFS / Local Hash
    participant BF as BondFlow.sol
    participant CL as Chainlink Price Feed (ETH/USD)
    participant Keep as Chainlink Automation
    participant SBT as TenantReputationNFT.sol

    Note over L,T: Phase 1: Onboarding & Condition Anchoring
    L->>IPFS: Upload walkthrough video & inventory checklist
    IPFS-->>L: Returns IPFS CID / SHA-256 Hash
    L->>BF: createLease(tenantAddr, rentUSD, depositUSD, conditionHash)
    T->>CL: Read live ETH/USD price
    T->>BF: signAndDeposit(leaseId) [Transfers required ETH]
    Note over BF: Lease becomes ACTIVE

    Note over L,T: Phase 2: Tenancy & Rent Tracking
    loop Monthly Payment
        T->>BF: payMonthlyRent(leaseId) [ETH converted from USD]
        BF->>BF: Increment on-time payment counter
    end

    Note over L,T: Phase 3: Move-Out & Settlement
    T->>BF: initiateMoveOut(leaseId)
    Note over BF: 7-Day Dispute Window Starts

    alt Clean Checkout (Landlord Approves)
        L->>BF: approveFullRefund(leaseId)
        BF->>T: Refund deposit (+ accrued yield)
        BF->>SBT: mintPrimeTenantBadge(tenantAddr)
    else Landlord Inactive (Anti-Ghosting Trigger)
        Keep->>BF: checkUpkeep() triggers performUpkeep() after 7 days
        BF->>T: Auto-refund 100% deposit
    else Damage Disputed
        L->>BF: claimDeduction(leaseId, claimAmountUSD, damageProofHash)
        T->>BF: acceptClaim(leaseId) OR escalateToArbitration()
    end
```

---

## 5. Technical Specifications

### 5.1 Smart Contract Architecture
The protocol is built with modularity and security in mind:

1. **`BondFlow.sol` (Core Escrow & Logic):**
   * State management: `LeaseStatus { Created, Active, MoveOutPending, Settled, Disputed }`.
   * Integrates `AggregatorV3Interface` (Chainlink) for ETH/USD conversions.
   * Implements `AutomationCompatibleInterface` (Chainlink) for automated 7-day timeouts.
   * Guarded with OpenZeppelin `ReentrancyGuard` and role-based checks.

2. **`BondYieldVault.sol` (DeFi Yield Layer):**
   * ERC-4626 compliant mock vault simulating an Aave/Compound lending pool.
   * Generates simulated interest on the escrowed deposit during active tenancy.

3. **`TenantReputationNFT.sol` (Soulbound Credential):**
   * ERC-721 token where `transferFrom` and `safeTransferFrom` revert (non-transferable).
   * Mints verifiable reputation tiers: *Silver Tenant* (1 clean lease), *Gold Tenant* (3+ clean leases, 100% on-time rent).

### 5.2 Frontend Application (DApp)
* **Framework:** Vite + React.
* **Web3 Integration:** `wagmi`, `viem`, or `ethers.js` with MetaMask/Browser wallet support.
* **Client-Side Hashing:** Uses Web Crypto API (`crypto.subtle.digest`) so users can generate SHA-256 digests of gigabyte video files in seconds without server upload overhead.
* **IPFS Gateway:** Connects to Pinata / Web3.Storage for decentralized metadata storage.
* **UI Features:**
  * **Landlord Portal:** Lease generator, media hasher, damage claim submission.
  * **Tenant Portal:** Condition preview, USD/ETH live exchange calculator, rent pay button.
  * **Reputation Hub:** Interactive credit gauge and Soulbound NFT showcase.

---

## 6. Three-Week Implementation Roadmap

```
Week 1: Protocol Engineering & Testing
├── Setup development framework (Foundry / Hardhat)
├── Implement BondFlow.sol (Escrow, State Machine, Chainlink Price Feed)
├── Implement Chainlink Automation (Time-lock refund mechanism)
├── Implement TenantReputationNFT.sol (Soulbound ERC-721)
└── Write 100% test coverage suite (Deposit math, oracles, reentrancy, access control)

Week 2: Web3 Frontend & Non-Repudiation Layer
├── Scaffold Vite + React DApp with TailwindCSS
├── Integrate wallet connection (MetaMask / Wagmi)
├── Implement client-side video/photo SHA-256 hasher
├── Build Landlord Lease Creation & Tenant Approval views
└── Connect live frontend to local Anvil node / Sepolia testnet

Week 3: Dispute Settlement, Polish & Submission
├── Build Move-Out inspection comparison UI
├── Build Damage claim & automated timeout refund flow
├── Build Tenant Credit Score visualizer & SBT badge display
├── Deploy verified contracts to Sepolia testnet
└── Prepare final deliverables (README, architecture diagrams, demo video, presentation slides)
```

---

## 7. How BondFlow Maxims Academic & Industry Value

1. **Direct Alignment with Syllabus:** Combines **Problem Statement 8 (Decentralized Credit Scoring)** and **Problem Statement 7 (Multi-Sig Escrow & Payment Gateway)** from the workbook.
2. **Genuine FinTech Utility:** Transforms a passive, contentious security deposit into an active, interest-generating escrow with alternative credit underwriting.
3. **True Cryptographic Purpose:** Utilizes the blockchain for what it does best—**non-repudiation, tamper-evident timestamps, and trustless funds custody**—without putting unnecessary storage strain on-chain.
