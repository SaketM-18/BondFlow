# BondFlow: 3-Minute Backup Demo Video Walkthrough Script

**Document Purpose:** Exact second-by-second storyboard, voiceover narration, and operational instructions for recording the 3-minute high-definition backup video presentation.  
**Author:** Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)  
**Target Video Duration:** 3 minutes (180 seconds)  
**Resolution:** 1080p / 60 FPS

---

## Technical Recording Checklist

* **Network:** Local Anvil Node (ChainID 31337) or Sepolia Testnet.
* **Wallets Configured in MetaMask:**
  * Wallet 1: **Landlord** (`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`)
  * Wallet 2: **Tenant** (`0x70997970C51812dc3A010C7d01b50e0d17dc79C8`)
* **Contracts Deployed:** `BondFlow`, `TenantReputationNFT`, `BondYieldVault`, `MockV3Aggregator` (Demo Mode enabled with 120s dispute timer).
* **Browser:** Chrome / Brave with DevTools console open (optional) and clean zoom (100%).

---

## Detailed Second-by-Second Video Storyboard

### Scene 1: Introduction & Architecture Overview (0:00 - 0:25)
* **Visual:** Browser showing the BondFlow Home Page with animated banner, navigation bar, and active wallet badge.
* **Action:** Mouse hovers over "BondFlow: Condition-Anchored Tenancy Protocol" subtitle and protocol metrics.
* **Voiceover (Shreyash):**
  > "Welcome to BondFlow, a decentralized tenancy bond protocol built on Ethereum. Every year, over $100 billion in residential security deposits are locked in contentious, zero-yield escrow accounts. Landlords ghost tenants, arbitrary deductions are enforced without evidence, and punctual tenants gain zero credit history. BondFlow solves this with cryptographic non-repudiation, Chainlink dynamic pricing, automated anti-ghosting time-locks, and Soulbound credit scoring. Let's see it in action."

---

### Scene 2: Lease Creation & Client-Side Media Hashing (0:25 - 0:55)
* **Visual:** Landlord switches to "Landlord Portal". The Lease Creation Form is displayed.
* **Action:**
  1. Landlord inputs Tenant Address: `0x70997970C51812dc3A010C7d01b50e0d17dc79C8`.
  2. Inputs Rent: `$500 USD` | Deposit: `$1,500 USD`.
  3. Drags and drops `walkthrough_video_unit4b.mp4` into the dropzone.
  4. Real-time client-side hashing indicator calculates SHA-256 digest via Web Crypto API: `0x7a89f...b34`.
  5. Landlord clicks **"Create On-Chain Lease"** and confirms MetaMask transaction.
* **Voiceover (Skanda / Shreyash):**
  > "First, the landlord creates the tenancy agreement. Notice how we do NOT upload heavy video files to Ethereum. Instead, our client-side Web Crypto hasher computes an unalterable SHA-256 cryptographic fingerprint in seconds. This hash anchors the move-in inspection condition on-chain for pennies, establishing absolute non-repudiation."

---

### Scene 3: Dynamic Oracle Pricing & Deposit Escrow (0:55 - 1:25)
* **Visual:** Switch MetaMask to Tenant account. Navigate to "Tenant Dashboard". Active lease card appears with "Awaiting Tenant Signature".
* **Action:**
  1. Tenant views the condition hash verification badge and live Chainlink ETH/USD rate (\$3,000 / ETH).
  2. The DApp dynamically computes the required security deposit: `0.5000 ETH` ($1,500 USD).
  3. Tenant clicks **"Sign & Deposit Bond"**. MetaMask pops up with exact `msg.value` (0.5 ETH).
  4. Tenant approves transaction. Toast notification alerts "Lease Activated! Deposit forwarded to Yield Vault".
* **Voiceover (Saket / Shreyash):**
  > "The tenant connects their wallet. Notice our Chainlink Price Feed integration: the lease terms are pegged to USD to protect both parties from volatility, while settlement occurs in real-time ETH. The tenant signs the agreement and deposits 0.5 ETH. The funds are immediately routed into our BondYieldVault to generate 5% APY while locked."

---

### Scene 4: Monthly Rent Payment & Decentralized Credit Counter (1:25 - 1:55)
* **Visual:** Tenant dashboard shows lease status `ACTIVE`. Rent payment widget shows "Due in 30 Days" and "On-Time Counter: 0".
* **Action:**
  1. Tenant clicks **"Pay Monthly Rent ($500 USD)"**.
  2. Transaction confirms.
  3. The on-time rent payment counter on the dashboard increments from `0` to `1`, and credit health indicator pulses green.
  4. The rent in ETH is forwarded directly to the landlord's wallet without intermediary custodial delay.
* **Voiceover (Shreyash):**
  > "During tenancy, the tenant pays monthly rent directly through the smart contract. Our contract tracks on-time vs late payments on-chain. Each punctual payment builds verifiable decentralized credit history, laying the foundation for their credit tier."

---

### Scene 5: Move-Out Initiation & Anti-Ghosting Time-Lock (1:55 - 2:30)
* **Visual:** Tenancy concludes. Tenant clicks **"Initiate Move-Out"**.
* **Action:**
  1. Lease status shifts to `MoveOutPending`.
  2. An Anti-Ghosting Countdown timer appears, counting down 120 seconds (demo mode).
  3. Landlord account deliberately remains silent (simulating ghosting).
  4. The timer reaches `00:00`.
  5. The Chainlink Automation keeper trigger fires (or tenant clicks "Execute Anti-Ghosting Refund").
  6. Transaction executes automatically.
* **Voiceover (Saket / Shreyash):**
  > "When the lease ends, the tenant initiates move-out. This activates our Chainlink Automation time-lock. In production, the landlord has 7 days to submit itemized damage claims with proof. If the landlord ghosts the tenant, the contract automatically releases a 100% refund. No disputes, no trapped money, and zero centralized intervention."

---

### Scene 6: Full Refund, Yield Payout & Soulbound NFT Showcase (2:30 - 3:00)
* **Visual:** Switch to "Reputation Showcase" tab.
* **Action:**
  1. Tenant's wallet balance displays full principal refund (`0.5000 ETH`) + accrued interest (`0.0250 ETH`).
  2. The Reputation Showcase renders the newly minted **Soulbound Prime Tenant NFT**.
  3. Card dynamically displays SVG badge: **Gold Tenant Tier**, Lease ID `#1`, On-Time Rent: `3 Months`, and Non-Transferable status.
  4. Show attempt to transfer token in MetaMask: transaction fails / transfer is disabled.
* **Voiceover (Shreyash):**
  > "Upon settlement, the tenant receives their full 0.5 ETH deposit plus 5% interest generated by the vault. Simultaneously, our TenantReputationNFT contract mints a Soulbound Token. This credential is permanently bound to the tenant's wallet address, allowing them to verify their stellar tenancy record and negotiate lower security deposits on future rentals. BondFlow transforms rental escrow into an active, equitable financial layer."

---

## Backup Video File Delivery Specifications

* **Filename:** `bondflow_demo_3min_backup.mp4`
* **Audio Track:** Stereo 48kHz AAC
* **Host Locations:** GitHub Release assets / Google Drive presentation link in repository README.
