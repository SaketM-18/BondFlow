# BondFlow: Viva Defense Rehearsal Guide & Examiner Q&A Cheat Sheet

**Document Version:** 1.0.0  
**Author:** Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)  
**Contributors:** Saket (Lead Protocol), Skanda (Frontend)  
**Track:** FinTech & Blockchain Engineering  
**Rehearsal Duration:** 15 Minutes (10 min Presentation + 5 min Viva Defense)

---

## 1. Team Role Allocation & Speaking Order

```
+-----------------------------------------------------------------------------------+
| Total Presentation Time: 10 Minutes (Strictly Enforced)                           |
+-----------------------------------------------------------------------------------+
| 00:00 - 02:30 | Shreyash: Market Problem, $100B Friction & FinTech Relevance      |
| 02:30 - 05:30 | Saket: Protocol Architecture, Oracles, Reentrancy & Security      |
| 05:30 - 08:00 | Skanda: Web3 Frontend, Client SHA-256 Hasher & Live DApp Demo     |
| 08:00 - 10:00 | Shreyash: Bond Yield Layer, Soulbound Credit Scoring & Summary    |
| 10:00 - 15:00 | Entire Team: Technical Viva Defense & Evaluator Q&A               |
+-----------------------------------------------------------------------------------+
```

---

## 2. In-Depth Examiner Q&A Defense Cheat Sheet

### Category A: Core Blockchain & Smart Contract Architecture

#### Q1: "Why did you choose ETH for rental deposits instead of a stablecoin like USDC?"
* **Primary Respondent:** Saket
* **Defense:**
  > "In this project, our primary academic objective was to demonstrate real-time dynamic oracle calculation and dynamic gas custody using Chainlink Price Feeds. Denominating the agreement in USD while settling in ETH proves that our smart contract can dynamically adapt to crypto market fluctuations using real-time price feeds. In an enterprise commercial deployment, the vault would escrow ERC-20 stablecoins like USDC to eliminate currency volatility, or utilize an overcollateralization buffer."

#### Q2: "How does the contract defend against Reentrancy attacks during deposit refunds?"
* **Primary Respondent:** Saket
* **Defense:**
  > "We employ a two-layer defense-in-depth architecture. First, we integrate OpenZeppelin's audited `ReentrancyGuard` and apply the `nonReentrant` modifier to every payable and fund disbursement function. Second, and more importantly, we strictly adhere to the Checks-Effects-Interactions pattern: in `approveFullRefund()`, `acceptDeduction()`, and `_executeDisputeTimeoutRefund()`, we update the lease status to `Settled` and zero out `lease.depositWeiLocked = 0` in contract storage *before* initiating any external `.call{value: ...}` to tenant or landlord addresses."

#### Q3: "Why not store walkthrough videos on IPFS directly from the contract?"
* **Primary Respondent:** Skanda
* **Defense:**
  > "Smart contracts cannot directly execute HTTP requests or process raw multi-gigabyte video files. Furthermore, storing large media on-chain is economically unfeasible—storing 1 GB on Ethereum mainnet would cost tens of thousands of dollars in gas. BondFlow utilizes client-side hashing via the browser's native Web Crypto API (`crypto.subtle.digest('SHA-256')`). The resulting 32-byte hash acts as a cryptographic fingerprint anchored on-chain for pennies, guaranteeing non-repudiation while media remains safely off-chain."

---

### Category B: Oracles, Automation & Gas Engineering

#### Q4: "What happens if the Chainlink ETH/USD price feed stalls or returns stale data?"
* **Primary Respondent:** Saket
* **Defense:**
  > "We implemented four strict sanity checks in `_getValidatedPrice()`:
  > 1. `price > 0` (protects against zero or negative price reports).
  > 2. `updatedAt != 0` and `updatedAt <= block.timestamp` (protects against uninitialized or future timestamps).
  > 3. `block.timestamp - updatedAt <= 3 hours` (`ORACLE_MAX_STALENESS`), reverting if the feed has not heartbeat within 3 hours.
  > 4. `answeredInRound >= roundId`, guaranteeing round completeness. If any condition fails, the contract reverts safely with `OracleDataStale()` or `InvalidOraclePrice()`."

#### Q5: "How does Chainlink Automation prevent landlord ghosting without centralized servers?"
* **Primary Respondent:** Shreyash
* **Defense:**
  > "Our contract implements Chainlink's `AutomationCompatibleInterface`. The Chainlink decentralized keeper network continuously queries `checkUpkeep()`. The contract inspects all pending move-out lease IDs. If the dispute deadline has passed without landlord response, `checkUpkeep()` returns `true` with the expired `leaseId`. The decentralized network of nodes automatically calls `performUpkeep()`, releasing a 100% refund. Furthermore, we implemented a permissionless fallback `manualEmergencyUpkeep(uint256 leaseId)` so any tenant can trigger their refund directly if keeper nodes ever experience latency."

#### Q6: "How did you optimize storage gas costs in Solidity?"
* **Primary Respondent:** Saket / Shreyash
* **Defense:**
  > "In Solidity, writing to a new storage slot costs 20,000 gas (`SSTORE`). We utilized bit-level struct packing:
  > - **Slot 0 (23/32 bytes):** `landlord` (20 bytes), `status` (1 byte), `tenantSigned` (1 byte), `landlordApprovedRefund` (1 byte).
  > - **Slot 1 (32/32 bytes):** `tenant` (20 bytes), `onTimeRentPaymentsCount` (4 bytes), `totalRentPaymentsCount` (4 bytes), `createdAt` (4 bytes) — perfectly packed.
  > - **Slot 2 (24/32 bytes):** 6 timestamps packed into 4-byte `uint32` values.
  > By packing 14 variables into 3 slots instead of 14 separate slots, we save 11 `SSTORE` operations, reducing lifecycle gas consumption by over **220,000 gas**."

---

### Category C: Tokenomics, Soulbound NFTs & FinTech Economics

#### Q7: "What prevents a bad tenant from buying a Prime Tenant NFT from a good tenant?"
* **Primary Respondent:** Shreyash
* **Defense:**
  > "Our `TenantReputationNFT` implements the Soulbound Token (SBT) standard. In OpenZeppelin v5, all token transfers pass through the internal `_update(address to, uint256 tokenId, address auth)` hook. We overrode this hook to check if `from != address(0)` and `to != address(0)`. If both are non-zero, it signifies a secondary market transfer, and the contract reverts with custom error `SoulboundTokenCannotBeTransferred()`. Additionally, `approve()` and `setApprovalForAll()` unconditionally revert, ensuring credentials permanently bind to the tenant's wallet."

#### Q8: "How does the BondYieldVault guarantee that tenant principal is never lost?"
* **Primary Respondent:** Shreyash
* **Defense:**
  > "The `BondYieldVault` enforces an inviolable capital protection floor: when withdrawing escrow, the contract checks `address(this).balance >= principal`. The accrued yield payout is strictly capped to the surplus liquidity buffer above total locked principal (`address(this).balance - totalPrincipalLocked`). If the yield reserve is depleted, the vault disburses 100% of the principal with 0 yield rather than failing or haircutting the tenant's principal."

#### Q9: "How does BondFlow generate decentralized credit scores?"
* **Primary Respondent:** Shreyash
* **Defense:**
  > "During tenancy, whenever `payMonthlyRent()` is called, the contract evaluates `block.timestamp <= nextRentDueDate`. If true, `onTimeRentPaymentsCount` increments; otherwise `lateRentPaymentsCount` increments. Upon lease completion, this verifiable on-chain record determines the Soulbound NFT badge tier:
  > - **Silver Tier:** 1 clean exit with standard payment fidelity.
  > - **Gold Tier:** 3+ on-time monthly payments.
  > - **Platinum Tier:** 6+ on-time monthly payments (flawless tenancy).
  > Future landlords can query `reputationNFT.getTier(tokenId)` or `onTimePaymentsOf(tokenId)` to underwrite prospective tenants and offer reduced security deposits."

---

## 3. Rubric Score Maximization Checklist

| Course Evaluation Criteria | Max Marks | Our Demonstrated Evidence |
| :--- | :---: | :--- |
| **Solidity & Blockchain Concepts** | **25%** | Complete 5-stage state machine, 3 tightly packed storage slots, Soulbound ERC-721 token, 101/101 passing tests. |
| **Working Deployment + Oracles** | **25%** | Live Sepolia Chainlink ETH/USD Price Feed + Chainlink Automation keeper integration tested with automated simulations. |
| **Security, Access Control & Errors** | **15%** | OpenZeppelin `ReentrancyGuard`, Checks-Effects-Interactions, 12 custom errors, 45 audit defense tests. |
| **FinTech Relevance & Presentation** | **20%** | Escrow yield economics, decentralized credit underwriting, polished 12-slide presentation deck, 3-min video script. |
| **Collaboration, Git & Documentation** | **15%** | Git flow with 3 feature branches, conventional commits, comprehensive technical report, and setup guide. |
