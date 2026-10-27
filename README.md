# BondFlow: Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol

**Subject:** Blockchain (FinTech Track)  
**Lead Protocol & Security Architect:** Saket  
**Frontend & Web3 Integration Engineer:** Skanda  
**Tokenomics, Testnet Ops & Deliverables Lead:** Shreyash  

---

## 1. Protocol Overview

**BondFlow** is a decentralized tenancy escrow protocol that eliminates arbitrary rental deposit disputes, prevents landlord ghosting via automated time-locks, and turns on-time rent payments into portable on-chain credit credentials.

```
+-----------------------------------------------------------------------------------+
|                                     BONDFLOW                                      |
+-----------------------------------------------------------------------------------+
|  1. Condition Non-Repudiation  -->  SHA-256 Digest of Walkthrough Video/Checklist |
|  2. Trustless Escrow           -->  Smart Contract holds security deposit in ETH  |
|  3. Real-Time Oracles          -->  Chainlink ETH/USD Feed + Chainlink Automation |
|  4. Yield Generation           -->  Mock Yield Vault generates bond interest      |
|  5. Decentralized Credit       -->  Soulbound Reputation Token (SBT) upon exit    |
+-----------------------------------------------------------------------------------+
```

---

## 2. Smart Contract Architecture (Saket's Scope)

| Contract / Interface | Location | Purpose |
| :--- | :--- | :--- |
| `BondFlow.sol` | [src/BondFlow.sol](file:///src/BondFlow.sol) | Core state machine, escrow custody, rent tracking, dispute resolution, and keeper automation |
| `AggregatorV3Interface.sol` | [src/interfaces/AggregatorV3Interface.sol](file:///src/interfaces/AggregatorV3Interface.sol) | Chainlink decentralized oracle interface for live ETH/USD price conversion |
| `AutomationCompatibleInterface.sol` | [src/interfaces/AutomationCompatibleInterface.sol](file:///src/interfaces/AutomationCompatibleInterface.sol) | Chainlink Automation interface (`checkUpkeep` & `performUpkeep`) |
| `ITenantReputationNFT.sol` | [src/interfaces/ITenantReputationNFT.sol](file:///src/interfaces/ITenantReputationNFT.sol) | Interface for Soulbound Token (SBT) minted upon clean tenancy exit |
| `IBondYieldVault.sol` | [src/interfaces/IBondYieldVault.sol](file:///src/interfaces/IBondYieldVault.sol) | Interface for DeFi yield vault generating interest on locked deposits |

### State Machine Lifecycle
`Created` $\rightarrow$ `Active` $\rightarrow$ `MoveOutPending` $\rightarrow$ `Settled` (or `Disputed`)

---

## 3. Security & Optimization Highlights
* **Reentrancy Protection:** OpenZeppelin `ReentrancyGuard` on all state-modifying payable/transfer functions.
* **Checks-Effects-Interactions:** State storage slots zeroed out before transferring ETH.
* **Gas-Optimized Struct Packing:** Packed 9 variables across 3 storage slots for minimal SLOAD/SSTORE gas overhead.
* **Custom Errors:** Zero string reverts, saving significant deployment and execution gas.
* **Stale Price Protection:** Chainlink oracle round checks ensure prices older than 3 hours revert.

---

## 4. Setup & Testing Commands

### Prerequisites
* Foundry (`forge`, `anvil`, `cast`)
* Git

### Build
```bash
forge build
```

### Run Tests
```bash
forge test -vvv
```

### Run Gas Benchmarks
```bash
forge test --gas-report
```

### Run Local Deployment (Anvil)
```bash
forge script script/DeployBondFlow.s.sol
```

### Run Sepolia Testnet Deployment
```bash
forge script script/DeployBondFlow.s.sol --rpc-url $SEPOLIA_RPC_URL --broadcast --verify
```
