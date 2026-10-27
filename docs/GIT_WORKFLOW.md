# BondFlow Git Workflow & Branching Strategy

**Author:** Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)  
**Project:** BondFlow (Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol)  
**Standard:** Git Flow with Strict Peer Review & Branch Protection

---

## 1. Branch Topology & Responsibilities

To ensure independent development velocity, zero merge collisions, and high test coverage, the BondFlow repository follows a modular feature-branch topology:

```
main (Production / Tagged Releases / Sepolia Deployments)
  │
  ├── dev (Integration Staging / Local Anvil Testing)
        │
        ├── Saket (Lead Protocol & Security Architect)
        │     └── Core escrow state machine, Chainlink oracles, gas optimizations & audit
        │
        ├── Skanda (Frontend & Web3 Integration Engineer)
        │     └── React + Vite DApp, client-side Web Crypto SHA-256 hasher, wallet hooks
        │
        └── Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
              └── Soulbound NFT (SBT), BondYieldVault, deployment scripts, docs & slide deck
```

---

## 2. Branch Protection Rules

### `main` Branch
* **Protected:** Direct pushes strictly prohibited.
* **Release Gate:** Requires 100% passing test suite across Foundry unit, fork, and fuzz tests (`101/101 tests passed`).
* **Release Tags:** Annotated semantic versioning (`v1.0.0`).

### `dev` Branch
* **Integration Hub:** Used for end-to-end multi-contract happy path testing (Sync 3).
* **PR Requirements:** Minimum 1 peer review sign-off before fast-forward merge.

### Feature Branches (`Saket`, `Skanda`, `Shreyash`)
* Developers commit iteratively to their respective branches.
* Daily synchronizations (Sync 1 through Sync 5) to merge tested contracts into `dev`.

---

## 3. Commit Message Conventions

All team commits adhere to the **Conventional Commits** specification:

| Prefix | Usage Example |
| :--- | :--- |
| `feat:` | `feat(nft): implement Soulbound ERC-721 token with dynamic on-chain SVG` |
| `fix:` | `fix(vault): enforce principal liquidity floor before yield disbursement` |
| `test:` | `test(ghosting): add multi-tenant batch emergency auto-refund fixtures` |
| `docs:` | `docs(rubric): complete Technical Report and Viva defense cheat sheet` |
| `script:` | `script(oracle): add price fluctuation simulation runner ($2,000 to $3,500)` |
| `chore:` | `chore(ci): configure forge fmt and automated test action` |

---

## 4. Daily Synchronization Checkpoints

| Checkpoint | Milestone Focus | Validation Criteria |
| :--- | :--- | :--- |
| **Sync 1 (Day 1)** | Baseline Environment & SBT Scaffolding | Contracts compile with zero warnings; SBT rejects transfers. |
| **Sync 2 (Day 2)** | Oracles, Yield & Client Hasher | SHA-256 digest formats align; vault calculates APY. |
| **Sync 3 (Day 3)** | Settlement & Local Integration | Full 6-step Happy Path passes on Anvil node. |
| **Sync 4 (Day 4)** | Sepolia Deployment & Upkeep | Verified contracts live on Sepolia; keeper trigger verified. |
| **Sync 5 (Day 5)** | Hardening & Viva Rehearsal | Slide deck, demo video script, and defense cheat sheet ready. |
