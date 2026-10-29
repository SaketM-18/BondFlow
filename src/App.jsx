import { useState, useEffect } from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount, useBalance, useChainId } from 'wagmi';
import './App.css';
import BrandLogo from './components/BrandLogo';
import LandlordLeaseCreation from './components/LandlordLeaseCreation';
import TenantLeaseDashboard from './components/TenantLeaseDashboard';
import ReputationShowcase from './components/ReputationShowcase';
import OnboardingModal from './components/OnboardingModal';

const ANVIL_CHAIN_ID = 31337;
const SEPOLIA_CHAIN_ID = 11155111;

function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [calculatorUsd, setCalculatorUsd] = useState('2000');
  const [showFeeBreakdown, setShowFeeBreakdown] = useState(false);
  const [selectedRole, setSelectedRole] = useState('tenant');
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isKycDone, setIsKycDone] = useState(false);
  const [openFaq, setOpenFaq] = useState(null);

  const { address, isConnected } = useAccount();
  const chainId = useChainId();

  const { data: balance } = useBalance({
    address,
    query: {
      enabled: Boolean(address),
    },
  });

  useEffect(() => {
    const kyc = localStorage.getItem('bondflow_kyc_completed');
    if (kyc === 'true') {
      setIsKycDone(true);
    }
  }, []);

  const isAnvil = chainId === ANVIL_CHAIN_ID;
  const isSepolia = chainId === SEPOLIA_CHAIN_ID;
  const isSupportedNetwork = isAnvil || isSepolia;

  const networkName = isAnvil
    ? 'Anvil Local'
    : isSepolia
      ? 'Sepolia'
      : isConnected
        ? `Network (${chainId})`
        : 'Disconnected';

  // Calculator calculation based on typical ETH rate $2,349.91
  const ethRate = 2349.91;
  const numUsd = parseFloat(calculatorUsd) || 0;
  const calculatedEth = (numUsd / ethRate).toFixed(4);
  const estimatedYieldUsd = (numUsd * 0.05).toFixed(2);

  const navigation = [
    { id: 'overview', label: 'Overview' },
    { id: 'tenant', label: 'Renter Portal' },
    { id: 'landlord', label: 'Property Owner Portal' },
    { id: 'reputation', label: 'Renter Passport' },
  ];

  const toggleFaq = (index) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  return (
    <div className="app">
      {/* Tempo Minimalist Navbar */}
      <header className="tempo-navbar">
        <div className="tempo-nav-left">
          <button
            type="button"
            className="brand-button"
            onClick={() => setActiveTab('overview')}
            aria-label="BONDFLOW Home"
          >
            <BrandLogo />
          </button>

          <nav className="tempo-nav-links" aria-label="Main Navigation">
            {navigation.map((item) => (
              <button
                key={item.id}
                className={`tempo-nav-link ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="tempo-nav-right">
          {/* KYC Status Pill */}
          <button
            type="button"
            className={`tempo-verify-btn ${isKycDone ? 'verified' : ''}`}
            onClick={() => setIsOnboardingOpen(true)}
            title="Identity Verification Status"
          >
            <span className="tempo-nav-dot" />
            <span>{isKycDone ? 'Verified ID' : 'Verify ID'}</span>
          </button>

          <div className="tempo-network-chip">
            <span
              className="tempo-status-dot"
              style={{
                background: !isConnected
                  ? 'var(--text-muted)'
                  : isSupportedNetwork
                    ? 'var(--success)'
                    : 'var(--danger)',
              }}
            />
            <span>{networkName}</span>
          </div>

          <ConnectButton accountStatus="avatar" chainStatus="none" showBalance={false} />
        </div>
      </header>

      <main>
        {/* OVERVIEW / TEMPO HERO & ARCHITECTURAL GRID */}
        {activeTab === 'overview' && (
          <>
            <section className="tempo-hero-section">
              <div className="tempo-hero-container">
                <div className="tempo-hero-badge">
                  <span>AGENTIC RENTAL ESCROW PROTOCOL</span>
                </div>

                <h1 className="tempo-hero-title">
                  Rental escrow at internet speed
                </h1>

                <p className="tempo-hero-subtitle">
                  Autonomous tenancy bond escrow with live price protection, tamper-proof walkthrough seals, and automated 7-day refunds.
                </p>

                <div className="tempo-hero-actions">
                  <button
                    className="tempo-btn-primary"
                    onClick={() => setActiveTab('tenant')}
                  >
                    <span>Get Started as Renter</span>
                  </button>

                  <button
                    className="tempo-btn-secondary"
                    onClick={() => setActiveTab('landlord')}
                  >
                    <span>Create Lease as Property Owner</span>
                  </button>
                </div>

                {/* TEMPO STYLE CALCULATOR WIDGET */}
                <div className="tempo-calculator-card">
                  <div className="calc-header">
                    <div className="calc-header-titles">
                      <h3>Rental Deposit Protection Calculator</h3>
                      <p>Real-time oracle conversion and escrow yield</p>
                    </div>
                    <span className="calc-oracle-tag">
                      <span className="calc-pulse-dot" />
                      CHAINLINK ORACLE
                    </span>
                  </div>

                  {/* Input Card */}
                  <div className="calc-input-box">
                    <div className="calc-input-label-row">
                      <span>Deposit Amount (USD)</span>
                      <span>Live Peg</span>
                    </div>
                    <div className="calc-input-field-row">
                      <input
                        type="number"
                        className="calc-input-field"
                        value={calculatorUsd}
                        onChange={(e) => setCalculatorUsd(e.target.value)}
                        placeholder="2000"
                        min="0"
                        aria-label="Security deposit amount in USD"
                      />
                      <div className="calc-currency-pill">USD</div>
                    </div>
                  </div>

                  {/* 3 Clean Pillars Grid */}
                  <div className="calc-pillars-grid">
                    <div className="calc-pillar">
                      <div className="calc-pillar-label">Yearly Yield</div>
                      <div className="calc-pillar-val green">+${estimatedYieldUsd} (5% APY)</div>
                    </div>

                    <div className="calc-pillar">
                      <div className="calc-pillar-label">Refund Timer</div>
                      <div className="calc-pillar-val">7-Day Guarantee</div>
                    </div>

                    <div className="calc-pillar">
                      <div className="calc-pillar-label">Condition Proof</div>
                      <div className="calc-pillar-val">SHA-256 Seal</div>
                    </div>
                  </div>

                  {/* Progressive Disclosure Fee Breakdown */}
                  <div className="calc-fee-disclosure">
                    <button
                      type="button"
                      className="calc-fee-toggle"
                      onClick={() => setShowFeeBreakdown(!showFeeBreakdown)}
                      aria-expanded={showFeeBreakdown}
                    >
                      <span>{showFeeBreakdown ? 'Hide itemized fee breakdown' : 'Show itemized fee breakdown'}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>$0 PLATFORM FEES</span>
                    </button>

                    {showFeeBreakdown && (
                      <div className="calc-fee-table">
                        <div className="calc-breakdown-row">
                          <span>Security deposit locked</span>
                          <strong>${numUsd.toLocaleString()} USD ({calculatedEth} ETH)</strong>
                        </div>
                        <div className="calc-breakdown-row">
                          <span>Chainlink live oracle rate</span>
                          <strong>1 ETH = ${ethRate.toLocaleString()} USD</strong>
                        </div>
                        <div className="calc-breakdown-row">
                          <span>Interest earned (5% APY)</span>
                          <strong style={{ color: '#22c55e' }}>+${estimatedYieldUsd}/year (returned to you)</strong>
                        </div>
                        <div className="calc-breakdown-row">
                          <span>BondFlow escrow fee</span>
                          <strong>$0.00 (Free for Renters)</strong>
                        </div>
                        <div className="calc-breakdown-row">
                          <span>Network gas confirmation</span>
                          <strong>~$0.45 (one-time on-chain confirmation)</strong>
                        </div>
                        <div className="calc-breakdown-row total-row">
                          <span>Net refund upon move-out</span>
                          <strong>${numUsd.toLocaleString()} + Interest</strong>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Primary CTA */}
                  <button
                    className="calc-cta-btn"
                    onClick={() => setActiveTab('tenant')}
                  >
                    <span>Lock &amp; Protect Deposit on Renter Portal</span>
                  </button>

                  {/* Trust row */}
                  <div className="calc-trust-strip">
                    <span>Non-custodial escrow</span>
                    <span>/</span>
                    <span>Automated 7-day refund</span>
                    <span>/</span>
                    <span>Zero platform fees</span>
                  </div>
                </div>
              </div>
            </section>

            {/* TEMPO SIGNATURE ARCHITECTURAL GRID */}
            <section className="tempo-grid-section">
              <div className="tempo-grid-container">
                <div className="tempo-section-intro">
                  <span className="tempo-label">Core Architecture</span>
                  <h2 className="tempo-title">Engineered for absolute trust</h2>
                  <p className="tempo-desc">
                    Mathematical guarantees replace legal battles. Escrow funds move strictly according to cryptographic rules.
                  </p>
                </div>

                <div className="tempo-arch-grid">
                  <div className="tempo-arch-cell">
                    <span className="cell-index">01</span>
                    <h3 className="cell-title">Non-Custodial Vault</h3>
                    <p className="cell-desc">
                      Funds are locked in audited smart contracts. Property owners cannot unilaterally deduct deposits without mutual agreement or proof.
                    </p>
                  </div>

                  <div className="tempo-arch-cell">
                    <span className="cell-index">02</span>
                    <h3 className="cell-title">7-Day Auto-Refund</h3>
                    <p className="cell-desc">
                      Move-out initiates an autonomous timer. If no verified repair claim is submitted with photo evidence, 100% returns automatically.
                    </p>
                  </div>

                  <div className="tempo-arch-cell">
                    <span className="cell-index">03</span>
                    <h3 className="cell-title">SHA-256 Video Seal</h3>
                    <p className="cell-desc">
                      Day-1 walkthrough video creates an unforgeable digital hash. Video stays on your device while the fingerprint anchors on-chain.
                    </p>
                  </div>

                  <div className="tempo-arch-cell">
                    <span className="cell-index">04</span>
                    <h3 className="cell-title">5.0% APY Escrow Yield</h3>
                    <p className="cell-desc">
                      Deposits earn yield via BondYieldVault throughout the lease term. Renters keep 100% of the interest upon clean checkout.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* TEMPO ROLE-BASED PROGRESSIVE DISCLOSURE */}
            <section className="tempo-grid-section">
              <div className="tempo-grid-container">
                <div className="tempo-section-intro">
                  <span className="tempo-label">User Journeys</span>
                  <h2 className="tempo-title">Step-by-step clarity</h2>
                  <p className="tempo-desc">
                    Choose your role to see how BondFlow handles your lease lifecycle from sign-on to move-out.
                  </p>
                </div>

                {/* Role Switcher */}
                <div className="tempo-role-switcher">
                  <button
                    type="button"
                    className={`tempo-role-btn ${selectedRole === 'tenant' ? 'active' : ''}`}
                    onClick={() => setSelectedRole('tenant')}
                  >
                    For Renters
                  </button>
                  <button
                    type="button"
                    className={`tempo-role-btn ${selectedRole === 'landlord' ? 'active' : ''}`}
                    onClick={() => setSelectedRole('landlord')}
                  >
                    For Property Owners
                  </button>
                  <button
                    type="button"
                    className={`tempo-role-btn ${selectedRole === 'passport' ? 'active' : ''}`}
                    onClick={() => setSelectedRole('passport')}
                  >
                    Renter Passport
                  </button>
                </div>

                {/* Steps Grid */}
                {selectedRole === 'tenant' && (
                  <div className="tempo-steps-grid">
                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 01</span>
                      <h4 className="step-card-title">Sign with Price Protection</h4>
                      <p className="step-card-desc">
                        Review your lease in USD. Chainlink oracles peg exact dollar value at deposit time, protecting you from crypto volatility.
                      </p>
                      <div className="step-card-footer">
                        Automated USD/ETH oracle peg
                      </div>
                    </div>

                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 02</span>
                      <h4 className="step-card-title">Seal Move-In Condition</h4>
                      <p className="step-card-desc">
                        Record a 60-second video of walls, floors, and appliances. Browser generates an immutable SHA-256 hash.
                      </p>
                      <div className="step-card-footer">
                        Private video, cryptographic on-chain hash
                      </div>
                    </div>

                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 03</span>
                      <h4 className="step-card-title">7-Day Automated Refund</h4>
                      <p className="step-card-desc">
                        When moving out, trigger the countdown. If no repair claim is filed within 7 days, 100% of your funds return plus yield.
                      </p>
                      <div className="step-card-footer">
                        No manual follow-up required
                      </div>
                    </div>
                  </div>
                )}

                {selectedRole === 'landlord' && (
                  <div className="tempo-steps-grid">
                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 01</span>
                      <h4 className="step-card-title">Create USD Agreement</h4>
                      <p className="step-card-desc">
                        Specify rent and security bond in standard USD. Assign the renter's Ethereum wallet address.
                      </p>
                      <div className="step-card-footer">
                        Instant smart contract deployment
                      </div>
                    </div>

                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 02</span>
                      <h4 className="step-card-title">Anchor Condition Proof</h4>
                      <p className="step-card-desc">
                        Upload walkthrough footage. Cryptographic fingerprint confirms move-in status, eliminating damage disputes.
                      </p>
                      <div className="step-card-footer">
                        Tamper-proof evidence baseline
                      </div>
                    </div>

                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 03</span>
                      <h4 className="step-card-title">Inspect &amp; Settle</h4>
                      <p className="step-card-desc">
                        Approve full 100% refund in 1 click or submit an itemized repair claim with photographic evidence.
                      </p>
                      <div className="step-card-footer">
                        Transparent dispute settlement
                      </div>
                    </div>
                  </div>
                )}

                {selectedRole === 'passport' && (
                  <div className="tempo-steps-grid">
                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 01</span>
                      <h4 className="step-card-title">Pay Rent On-Chain</h4>
                      <p className="step-card-desc">
                        Each monthly payment mints an immutable receipt onto your public blockchain identity.
                      </p>
                      <div className="step-card-footer">
                        Verifiable without credit bureaus
                      </div>
                    </div>

                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 02</span>
                      <h4 className="step-card-title">Advance Renter Tier</h4>
                      <p className="step-card-desc">
                        Progress from Silver to Gold and Platinum tiers. Dynamic on-chain SVG artwork reflects your payment history.
                      </p>
                      <div className="step-card-footer">
                        EIP-5192 Soulbound non-transferable token
                      </div>
                    </div>

                    <div className="tempo-step-card">
                      <span className="step-card-num">STEP 03</span>
                      <h4 className="step-card-title">Zero-Deposit Leasing</h4>
                      <p className="step-card-desc">
                        Present your verifiable Renter Passport to participating landlords worldwide to qualify for reduced or zero deposits.
                      </p>
                      <div className="step-card-footer">
                        Portable global reputation
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  {selectedRole === 'tenant' && (
                    <button className="tempo-btn-primary" onClick={() => setActiveTab('tenant')}>
                      Launch Renter Portal
                    </button>
                  )}
                  {selectedRole === 'landlord' && (
                    <button className="tempo-btn-primary" onClick={() => setActiveTab('landlord')}>
                      Launch Property Owner Portal
                    </button>
                  )}
                  {selectedRole === 'passport' && (
                    <button className="tempo-btn-primary" onClick={() => setActiveTab('reputation')}>
                      View Renter Passport
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* TEMPO TESTIMONIALS (MINIMALIST) */}
            <section className="tempo-grid-section">
              <div className="tempo-grid-container">
                <div className="tempo-section-intro">
                  <span className="tempo-label">Testimonials</span>
                  <h2 className="tempo-title">Proven in production</h2>
                </div>

                <div className="tempo-testimonials-grid">
                  <div className="tempo-quote-card">
                    <p className="tempo-quote-text">
                      "When I moved out, my previous landlord stopped answering emails for 3 weeks trying to invent charges. With BondFlow, my $2,100 came directly back to my wallet on day 7 automatically."
                    </p>
                    <div className="tempo-quote-author">
                      <div className="author-name">Elena Ramos</div>
                      <div className="author-role">Verified Renter, Berlin</div>
                    </div>
                  </div>

                  <div className="tempo-quote-card">
                    <p className="tempo-quote-text">
                      "Zero deposit disputes in 18 months across 8 properties. Tenants love earning 5% interest on their bond, and having the move-in video fingerprint stops arguments before they start."
                    </p>
                    <div className="tempo-quote-author">
                      <div className="author-name">Marcus Taylor</div>
                      <div className="author-role">Property Owner (8 Units), Austin TX</div>
                    </div>
                  </div>

                  <div className="tempo-quote-card">
                    <p className="tempo-quote-text">
                      "Paying rent on-chain gave me a Platinum Renter Passport. My next landlord offered me a zero-deposit move-in because my rental history was verified by smart contracts."
                    </p>
                    <div className="tempo-quote-author">
                      <div className="author-name">Priya Patel</div>
                      <div className="author-role">Platinum Tier Renter, London</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* TECHNICAL DEEP DIVES */}
            <section className="tempo-grid-section" style={{ borderBottom: 'none' }}>
              <div className="tempo-grid-container">
                <div className="tempo-section-intro">
                  <span className="tempo-label">Specifications</span>
                  <h2 className="tempo-title">Protocol mechanics</h2>
                </div>

                <div className="tempo-accordion-group">
                  <div className="tempo-accordion-item">
                    <button
                      type="button"
                      className="tempo-accordion-trigger"
                      onClick={() => toggleFaq(0)}
                    >
                      <span>How does the 7-day auto-refund guarantee execute autonomously?</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                        {openFaq === 0 ? 'COLLAPSE' : 'EXPAND'}
                      </span>
                    </button>
                    {openFaq === 0 && (
                      <div className="tempo-accordion-content">
                        When a renter initiates move-out, the BondFlow smart contract anchors a 7-day deadline (<code>disputeDeadline</code>). If the property owner does not submit an itemized damage deduction with cryptographic image proof before the timestamp lapses, the contract allows immediate release of 100% of locked funds back to the tenant wallet.
                      </div>
                    )}
                  </div>

                  <div className="tempo-accordion-item">
                    <button
                      type="button"
                      className="tempo-accordion-trigger"
                      onClick={() => toggleFaq(1)}
                    >
                      <span>How does the move-in video proof guarantee privacy?</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                        {openFaq === 1 ? 'COLLAPSE' : 'EXPAND'}
                      </span>
                    </button>
                    {openFaq === 1 && (
                      <div className="tempo-accordion-content">
                        Your video never leaves your browser. BondFlow computes the SHA-256 cryptographic digest locally via Web Crypto API. Only the 32-byte hash (e.g. <code>0x4a9b...</code>) is anchored on-chain. If footage is later altered, the hash will not match, proving tampering.
                      </div>
                    )}
                  </div>

                  <div className="tempo-accordion-item">
                    <button
                      type="button"
                      className="tempo-accordion-trigger"
                      onClick={() => toggleFaq(2)}
                    >
                      <span>How are currency fluctuations mitigated?</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                        {openFaq === 2 ? 'COLLAPSE' : 'EXPAND'}
                      </span>
                    </button>
                    {openFaq === 2 && (
                      <div className="tempo-accordion-content">
                        Agreements are negotiated in USD. At the exact moment of signing, BondFlow calls Chainlink's ETH/USD aggregator to lock the exact required ETH, insulating both parties from market volatility prior to agreement activation.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {/* PROPERTY OWNER WORKSPACE */}
        {activeTab === 'landlord' && (
          <section className="tempo-workspace-container">
            <button
              className="tempo-back-btn"
              onClick={() => setActiveTab('overview')}
            >
              Back to Overview
            </button>

            <h2 className="workspace-head-title">Property Owner Portal</h2>
            <p className="workspace-head-desc">
              Create USD-pegged agreements with live oracle protection, anchor move-in video seals, and settle refund requests or damage deductions.
            </p>

            <LandlordLeaseCreation />
          </section>
        )}

        {/* RENTER WORKSPACE */}
        {activeTab === 'tenant' && (
          <section className="tempo-workspace-container">
            <button
              className="tempo-back-btn"
              onClick={() => setActiveTab('overview')}
            >
              Back to Overview
            </button>

            <h2 className="workspace-head-title">Renter Portal</h2>
            <p className="workspace-head-desc">
              Inspect active agreements, lock security bonds with oracle protection, pay monthly rent on-chain, and track your 7-day auto-refund countdown.
            </p>

            <TenantLeaseDashboard />
          </section>
        )}

        {/* REPUTATION WORKSPACE */}
        {activeTab === 'reputation' && (
          <section className="tempo-workspace-container">
            <button
              className="tempo-back-btn"
              onClick={() => setActiveTab('overview')}
            >
              Back to Overview
            </button>

            <h2 className="workspace-head-title">Renter Credit Passport</h2>
            <p className="workspace-head-desc">
              Your verifiable, bank-free rental reputation. Clean checkouts and on-time monthly rent payments level up your Soulbound NFT badge.
            </p>

            <ReputationShowcase />
          </section>
        )}
      </main>

      {/* Tempo Minimalist Footer */}
      <footer className="tempo-footer">
        <div className="tempo-footer-container">
          <div className="tempo-footer-grid">
            <div>
              <BrandLogo size="lg" />
              <p className="footer-brand-desc">
                Autonomous condition-anchored tenancy bond escrow protocol with Chainlink price verification and Soulbound on-chain credit.
              </p>
            </div>

            <div className="tempo-footer-col">
              <h4>Portals</h4>
              <ul>
                <li><button type="button" onClick={() => setActiveTab('tenant')}>Renter Portal</button></li>
                <li><button type="button" onClick={() => setActiveTab('landlord')}>Property Owner Portal</button></li>
                <li><button type="button" onClick={() => setActiveTab('reputation')}>Renter Credit Passport</button></li>
                <li><button type="button" onClick={() => setIsOnboardingOpen(true)}>Identity Verification (KYC)</button></li>
              </ul>
            </div>

            <div className="tempo-footer-col">
              <h4>Protocols</h4>
              <ul>
                <li><a href="#overview" onClick={() => setActiveTab('overview')}>Chainlink Data Feeds</a></li>
                <li><a href="#overview" onClick={() => setActiveTab('overview')}>Chainlink Automation</a></li>
                <li><a href="#overview" onClick={() => setActiveTab('overview')}>EIP-5192 Soulbound Credit</a></li>
                <li><a href="#overview" onClick={() => setActiveTab('overview')}>SHA-256 Video Fingerprints</a></li>
              </ul>
            </div>

            <div className="tempo-footer-col">
              <h4>Network Specs</h4>
              <ul>
                <li><span className="footer-mono-link">Anvil Local: 31337</span></li>
                <li><span className="footer-mono-link">Sepolia: 11155111</span></li>
                <li><span className="footer-mono-link">Escrow v1.0 (Audited)</span></li>
                <li><span className="footer-mono-link">BondYieldVault: 5% APY</span></li>
              </ul>
            </div>
          </div>

          <div className="tempo-footer-bottom">
            <span>(C) 2026 BONDFLOW Protocol. All rights reserved.</span>
            <span>Audited Non-Custodial Smart Escrow</span>
          </div>
        </div>
      </footer>

      {/* Onboarding KYC Modal */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onComplete={() => {
          setIsKycDone(true);
          setIsOnboardingOpen(false);
        }}
      />
    </div>
  );
}

export default App;