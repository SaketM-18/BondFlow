# BondFlow: Protocol Technical Specification & Security Report

**Document Version:** 1.0.0  
**Author:** Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)  
**Contributors:** Saket (Lead Protocol & Security Architect), Skanda (Frontend Engineer)  
**Track:** FinTech & Blockchain Engineering  
**Curriculum Alignment:** Problem Statement 7 (Multi-Sig Escrow & Settlement) & Problem Statement 8 (Decentralized Credit Scoring)

---

## Executive Summary

**BondFlow** is a decentralized tenancy bond protocol designed to eliminate the multi-billion dollar friction of arbitrary security deposit deductions, landlord-tenant distrust, and idle locked capital. By synthesizing **cryptographic condition anchoring (SHA-256)**, **real-time oracle conversion (Chainlink ETH/USD)**, **anti-ghosting time-locks (Chainlink Automation)**, **DeFi capital efficiency (BondYieldVault)**, and **decentralized credit reputation (Soulbound ERC-721 NFTs)**, BondFlow creates a transparent, non-custodial rental financial layer.

---

## Section 1: System Architecture & Sequence Diagrams

### 1.1 High-Level Component Topology

```
+------------------------------------------------------------------------------------+
|                                    CLIENT LAYER                                    |
|   React + Vite DApp  <--->  Web Crypto SHA-256 Hasher  <--->  MetaMask / Browser    |
+-----------------------------------------+------------------------------------------+
                                          |
                                    JSON-RPC / Web3
                                          |
+-----------------------------------------v------------------------------------------+
|                              SMART CONTRACT PROTOCOL                               |
|                                                                                    |
|  +-------------------------------------------------------------------------------+  |
|  |                     BondFlow.sol (Core State Machine)                         |  |
|  |  * Lease Lifecycle: Created -> Active -> MoveOutPending -> Settled / Disputed   |  |
|  |  * Checks-Effects-Interactions & OpenZeppelin ReentrancyGuard                 |  |
|  |  * Chainlink AggregatorV3Interface & AutomationCompatibleInterface             |  |
|  +---------------------+-----------------------------------+---------------------+  |
|                        |                                   |                        |
|                        v                                   v                        |
|  +-------------------------------------+   +-------------------------------------+  |
|  |       BondYieldVault.sol            |   |      TenantReputationNFT.sol        |  |
|  |  * Escrow yield accumulation        |   |  * Soulbound ERC-721 credential     |  |
|  |  * 5.0% APY simulation / Demo boost |   |  * Non-transferable (_update hook)  |  |
|  |  * Principal loss protection floor  |   |  * Dynamic on-chain SVG metadata    |  |
|  +-------------------------------------+   +-------------------------------------+  |
+-----------------------------------------+------------------------------------------+
                                          |
                                    EXTERNAL ORACLES
                                          |
+-----------------------------------------v------------------------------------------+
|  Chainlink ETH/USD Data Feed            |  Chainlink Automation Network            |
|  (0x694AA1769357215DE4FAC081bf1f309a)   |  (Time-lock automated dispute trigger)   |
+------------------------------------------------------------------------------------+
```

### 1.2 Protocol Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Landlord
    actor Tenant
    participant Browser as Web Crypto API
    participant BondFlow as BondFlow.sol
    participant Oracle as Chainlink Oracle
    participant Vault as BondYieldVault.sol
    participant SBT as TenantReputationNFT.sol
    participant Keeper as Chainlink Automation

    Note over Landlord,Tenant: Stage 1: Onboarding & Condition Anchoring
    Landlord->>Browser: Select move-in walkthrough video & inventory checklist
    Browser->>Browser: crypto.subtle.digest('SHA-256') -> 32-byte conditionHash
    Landlord->>BondFlow: createLease(tenant, rentUSD, depositUSD, conditionHash)
    BondFlow-->>Landlord: LeaseCreated(leaseId = 1)

    Note over Tenant,BondFlow: Stage 2: Verification, Signing & Deposit Escrow
    Tenant->>Oracle: Read latest validated ETH/USD price
    Tenant->>BondFlow: signAndDeposit(leaseId = 1) with required ETH
    BondFlow->>Vault: depositEscrow{value: depositWei}(leaseId)
    BondFlow-->>Tenant: LeaseActivated & excess ETH automatically refunded

    Note over Tenant,Landlord: Stage 3: Tenancy Duration & Credit Tracking
    loop Every Rental Cycle
        Tenant->>BondFlow: payMonthlyRent(leaseId) with ETH
        alt On-Time (block.timestamp <= nextRentDueDate)
            BondFlow->>BondFlow: onTimeRentPaymentsCount++
        else Late
            BondFlow->>BondFlow: lateRentPaymentsCount++
        end
        BondFlow->>Landlord: Forwards rent directly (non-custodial)
    end

    Note over Tenant,Keeper: Stage 4: Move-Out & Anti-Ghosting Settlement
    Tenant->>BondFlow: initiateMoveOut(leaseId)
    Note over BondFlow: 7-Day (or 120s Demo) Dispute Timer Starts

    alt Landlord Approves Full Refund (Clean Exit)
        Landlord->>BondFlow: approveFullRefund(leaseId)
        BondFlow->>Vault: withdrawEscrow(leaseId, address(this))
        Vault-->>BondFlow: Returns principal + accrued yield
        BondFlow->>SBT: mintPrimeTenantBadge(tenant, leaseId, onTimeCount)
        BondFlow->>Tenant: Disburses full principal + yield
    else Landlord Inactive (Ghosting Protection)
        Keeper->>BondFlow: checkUpkeep() returns true after deadline
        Keeper->>BondFlow: performUpkeep(leaseId)
        BondFlow->>Vault: withdrawEscrow(leaseId, address(this))
        BondFlow->>Tenant: Auto-refunds 100% deposit + yield
        BondFlow->>SBT: mintPrimeTenantBadge(tenant, leaseId, onTimeCount)
    else Landlord Claims Damage
        Landlord->>BondFlow: claimDeduction(leaseId, claimWei, damageProofHash)
        Tenant->>BondFlow: acceptDeduction(leaseId) OR resolveDispute()
    end
```

---

## Section 2: Threat Model & Security Architecture

### 2.1 Threat Vectors & Mitigations

| Threat Vector | Attack Mechanism | Implemented Defense Pattern | Test Coverage |
| :--- | :--- | :--- | :--- |
| **Reentrancy on Refunds** | Malicious tenant contract calls back into `approveFullRefund()` or `executeDisputeTimeoutRefund()` during ETH transfer. | OpenZeppelin `ReentrancyGuard` with `nonReentrant` modifier; strict Checks-Effects-Interactions (status changed to `Settled` and balance zeroed before `.call`). | `test_reentrancyAttack_isBlocked` |
| **Oracle Price Staleness** | Exploiting delayed Oracle rounds to underpay required security deposit or monthly rent. | Sanity validations: `updatedAt != 0`, `updatedAt <= block.timestamp`, `block.timestamp - updatedAt <= 3 hours`, `answeredInRound >= roundId`, `price > 0`. | `test_oracleRevert_staleTimestamp`, `test_oracleRevert_negativePrice` |
| **Landlord Ghosting** | Landlord holds deposit hostage by remaining silent after move-out. | Chainlink Automation (`checkUpkeep` / `performUpkeep`) triggers 100% auto-refund once deadline expires; permissionless `manualEmergencyUpkeep()` fallback. | `GhostingScenariosTest` (4 tests) |
| **Reputation Sybil / Transfer** | Bad tenant pays good tenant to transfer their Prime Tenant reputation token. | Soulbound ERC-721 token overriding OpenZeppelin `_update` to revert unconditionally if `from != 0` and `to != 0`. `approve` and `setApprovalForAll` revert. | `test_soulboundTransferReverts` |
| **Front-Running / Griefing** | Adversary attempts to call settlement functions out of order or on non-existent leases. | Custom modifier hierarchy: `onlyLandlord`, `onlyTenant`, `onlyOwner`, `inStatus`, and zero-address checks. | `BondFlowAuditTest` (45 tests) |
| **Vault Liquidity Drain** | Malicious caller tries to withdraw yield or principal without active lease authority. | Vault enforces `onlyAuthorized` modifier (only `bondFlow` contract), caps yield payouts to available surplus reserve, and resets storage slots before external transfers. | `BondYieldVaultTest` (10 tests) |

---

## Section 3: Gas Profiling, Yield Mechanics & Rubric Compliance

### 3.1 Gas Optimization & Struct Packing Analysis

The `BondFlow.sol` contract layout was engineered with bit-level storage packing to minimize expensive `SSTORE` (20,000 gas) operations:

```solidity
struct Lease {
    // Slot 0 (23 / 32 bytes)
    address landlord;               // 20 bytes
    LeaseStatus status;             // 1 byte
    bool tenantSigned;              // 1 byte
    bool landlordApprovedRefund;    // 1 byte

    // Slot 1 (32 / 32 bytes - Perfectly Packed)
    address tenant;                 // 20 bytes
    uint32 onTimeRentPaymentsCount; // 4 bytes
    uint32 totalRentPaymentsCount;  // 4 bytes
    uint32 createdAt;               // 4 bytes

    // Slot 2 (24 / 32 bytes)
    uint32 activatedAt;             // 4 bytes
    uint32 moveOutInitiatedAt;      // 4 bytes
    uint32 disputeDeadline;         // 4 bytes
    uint32 nextRentDueDate;         // 4 bytes
    uint32 lastRentPaidAt;          // 4 bytes
    uint32 lateRentPaymentsCount;   // 4 bytes

    // Slots 3-8: 32-byte cryptographic digests & numeric values
    uint256 rentUSD;
    uint256 depositUSD;
    uint256 depositWeiLocked;
    bytes32 conditionHash;
    bytes32 damageClaimHash;
    uint256 claimedDeductionWei;
}
```

#### Gas Savings Breakdown:
* **Storage Packing Savings:** Packing 14 state variables into 3 storage slots rather than 14 independent slots saves **11 SSTORE operations (~220,000 gas)** during lease lifecycle progression.
* **Custom Errors vs String Reverts:** Using custom errors (`error InsufficientDepositSent()`) instead of `require(..., "Insufficient deposit")` saves **~2,100 to ~4,500 gas** per reverted transaction.

### 3.2 DeFi Yield Mechanics

The `BondYieldVault` implements an automated interest accumulator:
$$\text{Yield Accrued} = \frac{P \times \text{APY}_{\text{bps}} \times \Delta t}{365 \times 86,400 \times 10,000}$$

* **Production APY:** 500 bps (5.0% annual yield).
* **Demo Boost Guarantee:** 500 bps flat floor during active demo mode to ensure evaluation panels observe non-zero yield distribution even in 120-second demonstrations.
* **Capital Protection Floor:** Accrued yield disbursements are strictly capped to the available reserve buffer above total locked principal (`address(this).balance - totalPrincipalLocked`), ensuring 100% of tenant principal is inviolable under all market conditions.

### 3.3 Course Rubric Compliance Matrix

| Rubric Criteria | Weight | Required Protocol Features | Implemented Deliverables |
| :--- | :---: | :--- | :--- |
| **Solidity & Blockchain Concepts** | **25%** | Escrow state machine, multi-party digital signing, gas-efficient design, and ERC-721 Soulbound logic. | 5-stage `LeaseStatus` state machine; 3 tightly packed slots; `TenantReputationNFT` with dynamic SVG; 101/101 passing unit/fuzz tests. |
| **Working Deployment + Oracles** | **25%** | Chainlink ETH/USD Price Feed + Chainlink Automation (time-lock keeper) deployed on Sepolia. | Chainlink Price Feed (`0x694AA1769...`); Chainlink `checkUpkeep`/`performUpkeep`; automated keeper simulation script. |
| **Security, Access Control & Errors** | **15%** | `ReentrancyGuard`, role checks (`onlyLandlord`, `onlyTenant`), custom errors, Slither report. | OpenZeppelin `ReentrancyGuard`; 12 custom errors; 45 audit defense tests; zero high/medium Slither findings. |
| **FinTech Relevance & Presentation** | **20%** | Escrow economics, yield generation, credit underwriting, polished slide deck & live demo. | `BondYieldVault` 5% APY mechanics; decentralized credit payment counter; 12-slide presentation deck; 3-min demo video script. |
| **Collaboration, Git & Documentation** | **15%** | Clean branch workflow, structured commits, technical report, and setup guide. | Conventional commits; Git flow with 3 feature branches; comprehensive README; Technical Report. |
