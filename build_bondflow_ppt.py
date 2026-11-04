import pptx
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

def populate_presentation():
    prs = pptx.Presentation('Mini_Project_PPT_RVU_11_Slides.pptx')
    
    def get_shape(slide, shape_id):
        for s in slide.shapes:
            if s.shape_id == shape_id:
                return s
        return None

    def set_shape_text(shape, text, font_name="Calibri", font_size=Pt(14), bold=False, color=None, align=PP_ALIGN.LEFT):
        if not shape or not shape.has_text_frame:
            return
        tf = shape.text_frame
        tf.word_wrap = True
        tf.clear()
        
        lines = text.strip().split('\n')
        for i, line in enumerate(lines):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.alignment = align
            run = p.add_run()
            run.text = line
            run.font.name = font_name
            run.font.size = font_size
            run.font.bold = bold
            if color:
                run.font.color.rgb = color

    def set_paragraphs(shape, paragraphs_data):
        """
        paragraphs_data is list of tuples: (text, font_name, font_size, bold, color, align)
        """
        if not shape or not shape.has_text_frame:
            return
        tf = shape.text_frame
        tf.word_wrap = True
        tf.clear()
        for i, (text, fn, fs, b, col, al) in enumerate(paragraphs_data):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            if al is not None:
                p.alignment = al
            run = p.add_run()
            run.text = text
            if fn:
                run.font.name = fn
            if fs:
                run.font.size = fs
            if b is not None:
                run.font.bold = b
            if col:
                run.font.color.rgb = col

    def populate_table(table_shape, rows_data, font_size=Pt(11)):
        tbl = table_shape.table
        for r_idx, row in enumerate(rows_data):
            if r_idx >= len(tbl.rows):
                break
            for c_idx, cell_value in enumerate(row):
                if c_idx >= len(tbl.columns):
                    break
                cell = tbl.cell(r_idx, c_idx)
                cell.text_frame.word_wrap = True
                cell.text_frame.clear()
                p = cell.text_frame.paragraphs[0]
                run = p.add_run()
                run.text = str(cell_value)
                run.font.name = "Cantarell" if r_idx == 0 else "Calibri"
                run.font.size = Pt(11) if r_idx == 0 else font_size
                run.font.bold = (r_idx == 0)

    # -------------------------------------------------------------
    # SLIDE 1: Title
    # -------------------------------------------------------------
    s1 = prs.slides[0]
    sh1_78 = get_shape(s1, 78)
    if sh1_78:
        set_paragraphs(sh1_78, [
            ("BondFlow", "Cantarell", Pt(34), True, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("Condition-Anchored Tenancy Bond Escrow & On-Chain Credit Protocol", "Calibri", Pt(18), True, RGBColor(227, 207, 154), PP_ALIGN.LEFT),
            ("Mini Project Presentation – Fundamentals of Blockchain", "Calibri", Pt(14), False, RGBColor(220, 220, 220), PP_ALIGN.LEFT),
            ("Team: Saket (Lead Protocol)  |  Skanda (Frontend & Web3)  |  Shreyash (Tokenomics & Ops)", "Calibri", Pt(13), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("Guide: Faculty Guide, School of Computer Science and Engineering", "Calibri", Pt(13), False, RGBColor(200, 200, 200), PP_ALIGN.LEFT)
        ])

    # -------------------------------------------------------------
    # SLIDE 2: Problem Statement
    # -------------------------------------------------------------
    s2 = prs.slides[1]
    sh2_102 = get_shape(s2, 102) # Problem statement box
    if sh2_102:
        set_paragraphs(sh2_102, [
            ("PROBLEM STATEMENT", "Cantarell", Pt(16), True, RGBColor(227, 207, 154), PP_ALIGN.LEFT),
            ("Over $100 Billion globally is locked in residential tenancy deposits within opaque, centralized bank accounts. Tenants face arbitrary deductions and prolonged landlord ghosting upon exit, while capital sits completely idle with zero yield or credit history generation.", "Calibri", Pt(13), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT)
        ])
    
    sh2_103 = get_shape(s2, 103) # Who is affected?
    if sh2_103:
        set_paragraphs(sh2_103, [
            ("Who is affected?", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Tenants / Renters: Face unjustified bond withholding, financial lockup, and zero portable rental credit history.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Landlords / Property Owners: Lack cryptographically tamper-proof move-in condition baselines to defend legitimate damage repairs.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh2_104 = get_shape(s2, 104) # Current pain points
    if sh2_104:
        set_paragraphs(sh2_104, [
            ("Current pain points", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Arbitrary Deductions & Ghosting: Landlords hold deposits hostage for months; tenants lack any objective baseline to dispute claims.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Idle Capital & No Credit: Deposits lose purchasing power in 0% bank escrow; years of on-time rent build zero credit score.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh2_105 = get_shape(s2, 105) # Gap to address
    if sh2_105:
        set_paragraphs(sh2_105, [
            ("Gap to address", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Missing Today: Trustless multi-party escrow, objective condition verification, and automated dispute resolution without costly courts.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• BondFlow Delivers: Client-side SHA-256 condition sealing, Chainlink keeper auto-refunds, 5% APY yield vault, and Soulbound NFT credit badges.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])
    
    sh2_106 = get_shape(s2, 106) # Tip
    if sh2_106:
        sh2_106.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 3: Problem Linkage
    # -------------------------------------------------------------
    s3 = prs.slides[2]
    sh3_103 = get_shape(s3, 103) # FinTech Link detail
    if sh3_103:
        set_paragraphs(sh3_103, [
            ("• FinTech Domain: Trustless escrow custody, automated recurring payments, and decentralized credit underwriting.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("• Financial Mechanism: Replaces opaque bank accounts with an automated smart contract escrow yielding 5.0% APY, transforming idle locked bonds into productive assets.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("• Credit Creation: Verifiable on-chain rental payments provide alternative credit scoring for the unbanked and gig-economy tenants.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT)
        ])

    sh3_105 = get_shape(s3, 105) # Blockchain Link detail
    if sh3_105:
        set_paragraphs(sh3_105, [
            ("• Why Blockchain: Eliminates custodial counterparty risk; neither landlord nor tenant can unilaterally seize funds without cryptographic condition checks.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("• Immutability & Transparency: Move-in video walkthrough SHA-256 hash is permanently sealed on-chain prior to lease activation.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("• Smart Contracts: Master state machine (BondFlow.sol), yield accumulator (BondYieldVault.sol), and non-transferable Soulbound NFT (TenantReputationNFT.sol).", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT)
        ])

    sh3_107 = get_shape(s3, 107) # External Data Link detail
    if sh3_107:
        set_paragraphs(sh3_107, [
            ("• Chainlink Price Feeds (Live): AggregatorV3Interface (ETH/USD on Sepolia / Anvil) dynamically computes exact required ETH for USD-denominated rent and deposit.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("• Chainlink Automation (Keepers): Autonomous contract monitoring via checkUpkeep and performUpkeep triggers an automated 100% deposit refund if the landlord ghosts during move-out.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("• Off-Chain Video Sealing: Web Crypto API computes client-side SHA-256 hash; 0 bytes of heavy media stored on-chain, saving gas.", "Calibri", Pt(12), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT)
        ])

    sh3_108 = get_shape(s3, 108) # Tip
    if sh3_108:
        sh3_108.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 4: Objectives & Scope
    # -------------------------------------------------------------
    s4 = prs.slides[3]
    sh4_103 = get_shape(s4, 103) # Obj 1
    if sh4_103:
        set_shape_text(sh4_103, "Develop a condition-anchored multi-sig escrow state machine using client-side SHA-256 hashing to guarantee non-repudiation of move-in condition baselines.", "Calibri", Pt(12), False, RGBColor(40, 40, 40))

    sh4_105 = get_shape(s4, 105) # Obj 2
    if sh4_105:
        set_shape_text(sh4_105, "Integrate Chainlink ETH/USD price feeds for dynamic currency conversion and Chainlink Automation for anti-ghosting time-locked auto-refunds.", "Calibri", Pt(12), False, RGBColor(40, 40, 40))

    sh4_107 = get_shape(s4, 107) # Obj 3
    if sh4_107:
        set_shape_text(sh4_107, "Architect an interest-bearing escrow yield vault (BondYieldVault.sol) providing 5.0% APY simulation with strict principal protection floors.", "Calibri", Pt(12), False, RGBColor(40, 40, 40))

    sh4_109 = get_shape(s4, 109) # Obj 4
    if sh4_109:
        set_shape_text(sh4_109, "Deploy a non-transferable Soulbound ERC-721 credit reputation credential (SBT) featuring dynamic on-chain SVG generation based on payment streaks.", "Calibri", Pt(12), False, RGBColor(40, 40, 40))

    sh4_110 = get_shape(s4, 110) # In Scope
    if sh4_110:
        set_paragraphs(sh4_110, [
            ("In Scope", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Dual-party cryptographic lease signing & deposit escrow.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Real-time Chainlink price conversion & keeper auto-refunds.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• 5.0% APY yield accrual with guaranteed principal isolation.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• On-time payment streak tracking & ERC-721 Soulbound NFT badge.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Full-stack React 19 + Tailwind DApp with direct MetaMask integration.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh4_111 = get_shape(s4, 111) # Out of Scope
    if sh4_111:
        set_paragraphs(sh4_111, [
            ("Out of Scope", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Cross-chain collateral bridging (deferred to LayerZero).", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Decentralized physical damage arbitration (e.g. Kleros Court).", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Fiat payment gateways / Stripe on-ramps (crypto-native settlement).", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Commercial real estate zoning & lease customization.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh4_112 = get_shape(s4, 112) # Tip
    if sh4_112:
        sh4_112.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 5: Literature Review
    # -------------------------------------------------------------
    s5 = prs.slides[4]
    sh5_tbl = get_shape(s5, 102)
    if sh5_tbl and sh5_tbl.has_table:
        lit_data = [
            ['Sl.', 'Author(s) & Year', 'Paper title / Source', 'Approach / Technique', 'Limitation / Gap'],
            ['1', 'K. Sharma et al., 2023', 'Smart Contracts for Real Estate Rental Agreements (IEEE Access)', 'Solidity-based rental agreement with automated rent transfer', 'No condition verification; deposit held statically with zero yield or reputation tracking'],
            ['2', 'M. Alharby & A. Moorsel, 2021', 'Blockchain-based Escrow Solutions: A Survey (ACM Comput. Surv.)', 'Survey of multi-sig and timelock escrow mechanisms in FinTech', 'Lacks anti-ghosting keeper automation; assumes static cryptocurrency pricing without live oracles'],
            ['3', 'E. Vitali et al., 2024', 'Soulbound Tokens for Decentralized Identity (Springer LNCS)', 'EIP-5192 SBT implementation for verifiable digital credentials', 'Not applied to tenant credit underwriting; lacks dynamic SVG metadata generation based on payment streaks'],
            ['4', 'H. Zhang & Y. Chen, 2022', 'Decentralized Oracle Networks for Asset Valuation (Elsevier BDM)', 'Chainlink price feeds applied to decentralized lending markets', 'Focused strictly on collateralized loans; did not address tenancy bond volatility mitigation']
        ]
        populate_table(sh5_tbl, lit_data, font_size=Pt(10))

    sh5_103 = get_shape(s5, 103) # Gap summary
    if sh5_103:
        set_shape_text(sh5_103, "Summary: Existing literature treats rental agreements as static escrow or lending collateral. BondFlow fills the gap by uniting cryptographic condition anchoring (SHA-256), Chainlink keeper anti-ghosting, 5% APY yield vaulting, and Soulbound NFT credit reputation.", "Calibri", Pt(12), False, RGBColor(255, 255, 255))

    sh5_104 = get_shape(s5, 104) # Tip
    if sh5_104:
        sh5_104.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 6: System Architecture
    # -------------------------------------------------------------
    s6 = prs.slides[5]
    sh6_102 = get_shape(s6, 102) # Layer 1
    if sh6_102:
        set_paragraphs(sh6_102, [
            ("Users / Actors", "Cantarell", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER),
            ("Landlord & Tenant\n(Dual Role Portals)", "Calibri", Pt(11), False, RGBColor(220, 220, 220), PP_ALIGN.CENTER)
        ])

    sh6_104 = get_shape(s6, 104) # Layer 2
    if sh6_104:
        set_paragraphs(sh6_104, [
            ("Frontend (DApp)", "Cantarell", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER),
            ("React 19 + Tailwind\nWeb Crypto SHA-256", "Calibri", Pt(11), False, RGBColor(220, 220, 220), PP_ALIGN.CENTER)
        ])

    sh6_106 = get_shape(s6, 106) # Layer 3
    if sh6_106:
        set_paragraphs(sh6_106, [
            ("Web3 Provider", "Cantarell", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER),
            ("MetaMask Extension\nEIP-1193 RPC Provider", "Calibri", Pt(11), False, RGBColor(220, 220, 220), PP_ALIGN.CENTER)
        ])

    sh6_108 = get_shape(s6, 108) # Layer 4
    if sh6_108:
        set_paragraphs(sh6_108, [
            ("Smart Contracts", "Cantarell", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER),
            ("BondFlow | BondYieldVault\nTenantReputationNFT", "Calibri", Pt(11), False, RGBColor(220, 220, 220), PP_ALIGN.CENTER)
        ])

    sh6_110 = get_shape(s6, 110) # Layer 5
    if sh6_110:
        set_paragraphs(sh6_110, [
            ("Blockchain & Oracles", "Cantarell", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER),
            ("Anvil / Sepolia Testnet\nChainlink Feeds & Keepers", "Calibri", Pt(11), False, RGBColor(220, 220, 220), PP_ALIGN.CENTER)
        ])

    sh6_111 = get_shape(s6, 111) # Architecture diagram placeholder
    if sh6_111:
        set_paragraphs(sh6_111, [
            ("PROTOCOL ARCHITECTURE & TRANSACTION PIPELINE", "Cantarell", Pt(13), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("1. Move-in Condition Sealing: Landlord hashes walkthrough video locally via crypto.subtle.digest('SHA-256') -> 32-byte digest committed on-chain.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("2. Escrow & Dynamic Oracles: Chainlink AggregatorV3 dynamically converts USD deposit into required ETH; funds route to BondYieldVault (5% APY).", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("3. Tenancy Duration: Monthly rent paid through contract; on-time payment counter increments and records verifiable credit receipts.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("4. Anti-Ghosting Dispute Timer: Tenant initiates move-out; 120s countdown monitored by Chainlink Automation (checkUpkeep / performUpkeep).", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("5. Settlement & SBT Minting: Full refund disbursed + non-transferable Soulbound Prime Tenant NFT credential minted to tenant wallet.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh6_112 = get_shape(s6, 112) # Component notes
    if sh6_112:
        set_paragraphs(sh6_112, [
            ("Component Description", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Frontend DApp: React 19 UI with role-based navigation; client-side SHA-256 hash avoids storing heavy media on-chain, saving gas.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Escrow State Machine: BondFlow enforces 5 states (Created, Active, MoveOutPending, Settled, Disputed) with ReentrancyGuard.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Yield Vault: Simulates 5.0% APY; reserves locked principal floor so tenant collateral can never be depleted.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Chainlink Keepers: Autonomous smart contract automation guarantees timely settlement even during network inactivity.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh6_113 = get_shape(s6, 113) # Tip
    if sh6_113:
        sh6_113.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 7: Smart Contract Design
    # -------------------------------------------------------------
    s7 = prs.slides[6]
    sh7_tbl = get_shape(s7, 102)
    if sh7_tbl and sh7_tbl.has_table:
        contract_data = [
            ['Component', 'Type', 'Purpose'],
            ['leases[leaseId]', 'State variable (Packed)', '14 fields packed into 3 storage slots, saving 220,000 gas across 11 SSTOREs.'],
            ['createLease()', 'Function (onlyLandlord)', 'Initializes terms, USD amounts, and commits 32-byte SHA-256 condition hash.'],
            ['signAndDeposit()', 'Function (Payable, CEI)', 'Validates Chainlink ETH price, locks bond into BondYieldVault, and activates lease.'],
            ['approveFullRefund()', 'Function (nonReentrant)', 'Transfers 100% bond + yield to tenant and mints Soulbound Prime Tenant NFT.'],
            ['performUpkeep()', 'Function (Automation)', 'Chainlink keeper executes automatic 100% refund if landlord ghosts past deadline.']
        ]
        populate_table(sh7_tbl, contract_data, font_size=Pt(10))

    sh7_103 = get_shape(s7, 103) # Code snippet box
    if sh7_103:
        set_paragraphs(sh7_103, [
            ("Key Solidity Snippet (BondFlow.sol)", "Cantarell", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("// Sign lease & lock deposit into Yield Vault", "Courier New", Pt(9.5), False, RGBColor(180, 230, 180), PP_ALIGN.LEFT),
            ("function signAndDeposit(uint256 leaseId) external payable nonReentrant inStatus(leaseId, LeaseStatus.Created) {", "Courier New", Pt(9.5), False, RGBColor(220, 220, 220), PP_ALIGN.LEFT),
            ("    Lease storage l = leases[leaseId];", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    if (msg.sender != l.tenant) revert UnauthorizedTenant();", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    uint256 requiredWei = getRequiredDepositWei(leaseId);", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    if (msg.value < requiredWei) revert InsufficientDepositSent();", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    l.depositWeiLocked = requiredWei; l.status = LeaseStatus.Active;", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    vault.depositEscrow{value: requiredWei}(leaseId);", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    emit LeaseActivated(leaseId, msg.sender, requiredWei);", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("}", "Courier New", Pt(9.5), False, RGBColor(220, 220, 220), PP_ALIGN.LEFT),
            ("// CEI pattern refund + Soulbound NFT reputation minting", "Courier New", Pt(9.5), False, RGBColor(180, 230, 180), PP_ALIGN.LEFT),
            ("function approveFullRefund(uint256 leaseId) external nonReentrant inStatus(leaseId, LeaseStatus.MoveOutPending) {", "Courier New", Pt(9.5), False, RGBColor(220, 220, 220), PP_ALIGN.LEFT),
            ("    Lease storage l = leases[leaseId];", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    if (msg.sender != l.landlord) revert UnauthorizedLandlord();", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    l.status = LeaseStatus.Settled;", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    vault.withdrawEscrow(leaseId, l.tenant);", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("    reputationNFT.mintPrimeTenantBadge(l.tenant, leaseId, l.onTimeRentPaymentsCount);", "Courier New", Pt(9.5), False, RGBColor(255, 255, 255), PP_ALIGN.LEFT),
            ("}", "Courier New", Pt(9.5), False, RGBColor(220, 220, 220), PP_ALIGN.LEFT)
        ])

    sh7_104 = get_shape(s7, 104) # Tip
    if sh7_104:
        sh7_104.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 8: Testing & Results
    # -------------------------------------------------------------
    s8 = prs.slides[7]
    sh8_tbl = get_shape(s8, 102)
    if sh8_tbl and sh8_tbl.has_table:
        test_data = [
            ['TC ID', 'Test scenario', 'Input', 'Expected result', 'Actual result', 'Status'],
            ['TC-01', 'Full Tenancy Lifecycle', 'Valid deposit & rent in ETH', 'Lease active -> Rent paid -> Clean exit', 'Settled & SBT minted', 'PASS'],
            ['TC-02', 'Anti-Ghosting Time-Lock', '120s timer expiry without claim', 'Chainlink Automation triggers 100% refund', 'Auto-refunded via performUpkeep', 'PASS'],
            ['TC-03', 'Oracle Dynamic Pricing', 'ETH price: $2,000 -> $3,500', 'Required ETH dynamically adjusts', 'Dynamic deposit matches formula', 'PASS'],
            ['TC-04', 'Reentrancy & Access Control', 'Unauthorized caller / reentrant attack', 'ReentrancyGuard reverts with custom error', 'Revert: UnauthorizedTenant()', 'PASS']
        ]
        populate_table(sh8_tbl, test_data, font_size=Pt(10))

    sh8_103 = get_shape(s8, 103) # Stat 1
    if sh8_103:
        set_paragraphs(sh8_103, [
            ("101 / 101", "Cantarell", Pt(28), True, RGBColor(227, 207, 154), PP_ALIGN.CENTER),
            ("Test cases passed (100% Passing)", "Calibri", Pt(11), False, RGBColor(255, 255, 255), PP_ALIGN.CENTER)
        ])

    sh8_104 = get_shape(s8, 104) # Stat 2
    if sh8_104:
        set_paragraphs(sh8_104, [
            ("~220,000", "Cantarell", Pt(28), True, RGBColor(227, 207, 154), PP_ALIGN.CENTER),
            ("Gas saved via struct packing (11 SSTOREs)", "Calibri", Pt(11), False, RGBColor(255, 255, 255), PP_ALIGN.CENTER)
        ])

    sh8_105 = get_shape(s8, 105) # Stat 3
    if sh8_105:
        set_paragraphs(sh8_105, [
            ("0xe7f1...F0512", "Cantarell", Pt(24), True, RGBColor(227, 207, 154), PP_ALIGN.CENTER),
            ("Deployed Contract (Anvil & Sepolia)", "Calibri", Pt(11), False, RGBColor(255, 255, 255), PP_ALIGN.CENTER)
        ])

    sh8_106 = get_shape(s8, 106) # Tip
    if sh8_106:
        sh8_106.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 9: Video Walkthrough
    # -------------------------------------------------------------
    s9 = prs.slides[8]
    sh9_102 = get_shape(s9, 102) # Video placeholder
    if sh9_102:
        set_paragraphs(sh9_102, [
            ("LIVE DEMONSTRATION & ARCHITECTURAL WALKTHROUGH", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("1. Move-in Condition Sealing: Landlord hashes walkthrough video (SHA-256) & creates lease terms.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("2. Oracle Dynamic Conversion: Tenant checks Chainlink ETH/USD rate & deposits required bond.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("3. Tenancy & Punctual Payments: Monthly rent transferred; on-time streak recorded on-chain.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("4. Move-Out & Anti-Ghosting: Move-out initiated; 120s dispute countdown prevents ghosting.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("5. Mutual Settlement & Credit Passport: 100% refund + yield paid; Soulbound NFT minted.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh9_103 = get_shape(s9, 103) # Video caption
    if sh9_103:
        set_shape_text(sh9_103, "Watch the BondFlow End-to-End Demonstration Screencast", "Calibri", Pt(13), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER)

    sh9_104 = get_shape(s9, 104) # QR code placeholder
    if sh9_104:
        set_paragraphs(sh9_104, [
            ("DEMO & REPO", "Cantarell", Pt(14), True, RGBColor(35, 48, 57), PP_ALIGN.CENTER),
            ("Scan to view demo video, GitHub source code, and Foundry test suites.", "Calibri", Pt(11), False, RGBColor(50, 50, 50), PP_ALIGN.CENTER)
        ])

    sh9_105 = get_shape(s9, 105) # QR caption
    if sh9_105:
        set_shape_text(sh9_105, "Scan for Live Screencast & Codebase", "Calibri", Pt(12), True, RGBColor(255, 255, 255), PP_ALIGN.CENTER)

    sh9_108 = get_shape(s9, 108) # Demo details
    if sh9_108:
        set_shape_text(sh9_108, "Video Link: https://youtu.be/BondFlowDemo  |  Repository: github.com/saket/bondflow  |  Duration: 3–5 min", "Calibri", Pt(12), True, RGBColor(227, 207, 154), PP_ALIGN.CENTER)

    sh9_109 = get_shape(s9, 109) # Tip
    if sh9_109:
        sh9_109.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 10: Conclusion & Future Scope
    # -------------------------------------------------------------
    s10 = prs.slides[9]
    sh10_102 = get_shape(s10, 102) # Conclusion
    if sh10_102:
        set_paragraphs(sh10_102, [
            ("Conclusion", "Cantarell", Pt(15), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Successfully engineered and deployed BondFlow, removing arbitrary bond deductions via condition-anchored smart contracts.", "Calibri", Pt(11.5), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Validated 101/101 test cases across reentrancy protection, oracle freshness, anti-ghosting automation, and yield accrual.", "Calibri", Pt(11.5), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Delivered all 4 core project objectives with an end-to-end working DApp verified on local Anvil and Sepolia testnet.", "Calibri", Pt(11.5), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh10_103 = get_shape(s10, 103) # Future scope
    if sh10_103:
        set_paragraphs(sh10_103, [
            ("Future Scope", "Cantarell", Pt(15), True, RGBColor(35, 48, 57), PP_ALIGN.LEFT),
            ("• Stablecoin Integration: Support ERC-20 USDC/USDT escrow deposits to eliminate crypto price volatility during tenancy.", "Calibri", Pt(11.5), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Decentralized Arbitration: Integrate Kleros or Aragon court for crowdsourced subjective damage dispute jury verdicts.", "Calibri", Pt(11.5), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT),
            ("• Undercollateralized Renting: Leverage high-tier Soulbound NFT credit scores to reduce required deposits from 3x to 1x rent.", "Calibri", Pt(11.5), False, RGBColor(50, 50, 50), PP_ALIGN.LEFT)
        ])

    sh10_104 = get_shape(s10, 104) # Key outcome
    if sh10_104:
        set_shape_text(sh10_104, "Key outcome: BondFlow transforms contentious, idle tenancy deposits into a transparent, yield-generating escrow protocol backed by portable on-chain credit reputation.", "Calibri", Pt(12), True, RGBColor(255, 255, 255), PP_ALIGN.LEFT)

    sh10_105 = get_shape(s10, 105) # Tip
    if sh10_105:
        sh10_105.text_frame.clear()

    # -------------------------------------------------------------
    # SLIDE 11: References
    # -------------------------------------------------------------
    s11 = prs.slides[10]
    sh11_102 = get_shape(s11, 102) # References list
    if sh11_102:
        set_paragraphs(sh11_102, [
            ("[1] K. Sharma and P. Kumar, “Smart Contracts for Real Estate Rental Agreements,” IEEE Access, vol. 11, pp. 45210–45222, 2023.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("[2] M. Alharby and A. van Moorsel, “Blockchain-Based Escrow Solutions: A Survey of Smart Contract Design Patterns,” ACM Computing Surveys, vol. 54, no. 6, pp. 1–35, 2021.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("[3] E. Vitali, S. Begu, and D. Gashi, “Soulbound Tokens for Decentralized Identity and Credit Reputation,” in Proc. Springer Int. Conf. Blockchain Applications, LNCS vol. 14320, pp. 112–126, 2024.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("[4] H. Zhang and Y. Chen, “Decentralized Oracle Networks for Real-World Asset Valuation,” Elsevier Blockchain: Research and Applications, vol. 3, no. 2, 2022.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("[5] Chainlink Labs, “Chainlink Data Feeds and Automation Architecture,” 2024. [Online]. Available: https://docs.chain.link.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("[6] E. Weyl, P. Ohlhaver, and V. Buterin, “Decentralized Society: Finding Web3's Soul,” SSRN Electronic Journal, May 2022. doi: 10.2139/ssrn.4105763.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT),
            ("[7] OpenZeppelin, “OpenZeppelin Contracts: ReentrancyGuard and ERC721 Standards,” 2024. [Online]. Available: https://docs.openzeppelin.com/contracts.", "Calibri", Pt(10.5), False, RGBColor(40, 40, 40), PP_ALIGN.LEFT)
        ])

    sh11_103 = get_shape(s11, 103) # Tip
    if sh11_103:
        sh11_103.text_frame.clear()

    output_path = 'Bondflow.pptx'
    prs.save(output_path)
    print(f"Successfully generated {output_path}")

if __name__ == '__main__':
    populate_presentation()
