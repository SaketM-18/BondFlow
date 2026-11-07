import { useState, useEffect } from 'react';
import { useAccount, useChainId } from 'wagmi';
import './App.css';
import BrandLogo from './components/BrandLogo';
import LoginPage from './components/LoginPage';
import PortalSelectionBoxes from './components/PortalSelectionBoxes';
import LandlordLeaseCreation from './components/LandlordLeaseCreation';
import TenantLeaseDashboard from './components/TenantLeaseDashboard';
import ReputationShowcase from './components/ReputationShowcase';
import AccountProfileModal from './components/AccountProfileModal';
import CustomConnectWallet from './components/CustomConnectWallet';

const ANVIL_CHAIN_ID = 31337;
const SEPOLIA_CHAIN_ID = 11155111;

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState('Elena Ramos');
  const [userAvatar, setUserAvatar] = useState('');

  // Mode: 'hub' (two boxes) | 'tenant' (renter portal) | 'landlord' (property owner portal)
  const [portalMode, setPortalMode] = useState('hub');
  // Subtabs within tenant mode: 'leases' | 'passport' | 'calculator'
  const [tenantSubTab, setTenantSubTab] = useState('leases');
  // Subtabs within landlord mode: 'dashboard' | 'calculator'
  const [landlordSubTab, setLandlordSubTab] = useState('dashboard');
  // Subtab within hub mode: 'hub' | 'calculator'
  const [hubSubTab, setHubSubTab] = useState('hub');

  const [calculatorUsd, setCalculatorUsd] = useState('2000');
  const [showFeeBreakdown, setShowFeeBreakdown] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const { address, isConnected } = useAccount();
  const chainId = useChainId();

  // Load saved credentials on mount
  useEffect(() => {
    const loggedIn = localStorage.getItem('bondflow_logged_in') === 'true';
    if (loggedIn) {
      setIsLoggedIn(true);
      setUserName(localStorage.getItem('bondflow_user_name') || 'Elena Ramos');
      setUserAvatar(localStorage.getItem('bondflow_user_avatar') || '');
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

  // FinTech Calculator calculations (Chainlink ETH/USD benchmark: $2,349.91)
  const ethRate = 2349.91;
  const numUsd = parseFloat(calculatorUsd) || 0;
  const calculatedEth = (numUsd / ethRate).toFixed(4);
  const estimatedYieldUsd = (numUsd * 0.05).toFixed(2);

  const handleSwitchToAnvil = async () => {
    if (typeof window !== 'undefined' && window.ethereum) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x7a69' }],
        });
      } catch (switchError) {
        if (switchError.code === 4902 || switchError.message?.includes('Unrecognized')) {
          try {
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [
                {
                  chainId: '0x7a69',
                  chainName: 'Anvil Local',
                  rpcUrls: ['http://127.0.0.1:8545'],
                  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
                },
              ],
            });
          } catch (addError) {
            console.error('Failed to add Anvil network:', addError);
          }
        }
      }
    }
  };

  // Login handler
  const handleLogin = (name) => {
    const finalName = name || 'Elena Ramos';
    localStorage.setItem('bondflow_logged_in', 'true');
    localStorage.setItem('bondflow_user_name', finalName);
    setIsLoggedIn(true);
    setUserName(finalName);
    setPortalMode('hub');
    setHubSubTab('hub');
    showToast(`Logged in as ${finalName}`);
  };

  // Demo Login handler
  const handleDemoLogin = () => {
    const demoName = 'Elena Ramos';
    localStorage.setItem('bondflow_logged_in', 'true');
    localStorage.setItem('bondflow_user_name', demoName);
    localStorage.setItem('bondflow_kyc_completed', 'true');
    setIsLoggedIn(true);
    setUserName(demoName);
    setPortalMode('hub');
    setHubSubTab('hub');
    showToast('Demo session active: Elena Ramos');
  };

  // Log out of session
  const handleLogout = () => {
    localStorage.removeItem('bondflow_logged_in');
    setIsLoggedIn(false);
    setPortalMode('hub');
    setHubSubTab('hub');
    showToast('Logged out of session');
  };

  // Update profile
  const handleUpdateProfile = ({ name, avatar }) => {
    localStorage.setItem('bondflow_user_name', name);
    localStorage.setItem('bondflow_user_avatar', avatar);
    setUserName(name);
    setUserAvatar(avatar);
    showToast('Profile updated');
  };

  // Delete account / wipe credentials
  const handleDeleteAccount = () => {
    localStorage.removeItem('bondflow_logged_in');
    localStorage.removeItem('bondflow_user_name');
    localStorage.removeItem('bondflow_user_avatar');
    localStorage.removeItem('bondflow_kyc_completed');
    localStorage.removeItem('bondflow_kyc_name');
    localStorage.removeItem('bondflow_kyc_did');
    setIsLoggedIn(false);
    setUserName('Elena Ramos');
    setUserAvatar('');
    setPortalMode('hub');
    setHubSubTab('hub');
    showToast('Account data deleted. Signed out.');
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Handle portal selection from the two boxes
  const handleSelectPortal = (target) => {
    if (target === 'tenant') {
      setPortalMode('tenant');
      setTenantSubTab('leases');
    } else if (target === 'landlord') {
      setPortalMode('landlord');
      setLandlordSubTab('dashboard');
    } else if (target === 'passport') {
      setPortalMode('tenant');
      setTenantSubTab('passport');
    } else if (target === 'overview' || target === 'calculator') {
      setPortalMode('hub');
      setHubSubTab('calculator');
    }
  };

  // If not logged in, show the dedicated clean Login Page
  if (!isLoggedIn) {
    return (
      <LoginPage
        onLogin={handleLogin}
        onDemoLogin={handleDemoLogin}
      />
    );
  }

  return (
    <div className="app">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="tempo-toast">
          <span className="tempo-toast-dot" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Account Settings / Profile Modal */}
      <AccountProfileModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        userName={userName}
        userAvatar={userAvatar}
        onUpdateProfile={handleUpdateProfile}
        onLogout={handleLogout}
        onDeleteAccount={handleDeleteAccount}
      />

      {/* Tempo Minimalist Navbar - Clean Segmented Navigation */}
      <header className="tempo-navbar">
        <div className="tempo-nav-left">
          <button
            type="button"
            className="brand-button"
            onClick={() => {
              setPortalMode('hub');
              setHubSubTab('hub');
            }}
            aria-label="BONDFLOW Home"
          >
            <BrandLogo />
          </button>

          {/* 1-CLICK SEGMENTED PORTAL SWITCHER */}
          <div className="tempo-portal-switcher" role="tablist" aria-label="Portal Navigation">
            <button
              type="button"
              className={`tempo-portal-switcher-btn ${portalMode === 'hub' ? 'active' : ''}`}
              onClick={() => {
                setPortalMode('hub');
                setHubSubTab('hub');
              }}
              role="tab"
              aria-selected={portalMode === 'hub'}
              title="Return to Main Portal Hub"
            >
              Hub
            </button>

            <button
              type="button"
              className={`tempo-portal-switcher-btn ${portalMode === 'tenant' ? 'active' : ''}`}
              onClick={() => {
                setPortalMode('tenant');
                setTenantSubTab('leases');
              }}
              role="tab"
              aria-selected={portalMode === 'tenant'}
              title="Open Tenant Portal"
            >
              Tenant
            </button>

            <button
              type="button"
              className={`tempo-portal-switcher-btn ${portalMode === 'landlord' ? 'active' : ''}`}
              onClick={() => {
                setPortalMode('landlord');
                setLandlordSubTab('dashboard');
              }}
              role="tab"
              aria-selected={portalMode === 'landlord'}
              title="Open Property Owner Portal"
            >
              Owner
            </button>
          </div>

          {/* CONTEXTUAL SUB-NAV LINKS */}
          <nav className="tempo-subnav" aria-label="Portal Sub-Navigation">
            {portalMode === 'hub' && (
              <>
                <button
                  type="button"
                  className={`tempo-subnav-link ${hubSubTab === 'hub' ? 'active' : ''}`}
                  onClick={() => setHubSubTab('hub')}
                >
                  Overview
                </button>
                <button
                  type="button"
                  className={`tempo-subnav-link ${hubSubTab === 'calculator' ? 'active' : ''}`}
                  onClick={() => setHubSubTab('calculator')}
                >
                  Yield Calculator
                </button>
              </>
            )}

            {portalMode === 'tenant' && (
              <>
                <button
                  type="button"
                  className={`tempo-subnav-link ${tenantSubTab === 'leases' ? 'active' : ''}`}
                  onClick={() => setTenantSubTab('leases')}
                >
                  Agreements
                </button>
                <button
                  type="button"
                  className={`tempo-subnav-link ${tenantSubTab === 'passport' ? 'active' : ''}`}
                  onClick={() => setTenantSubTab('passport')}
                >
                  Credit Passport
                </button>
                <button
                  type="button"
                  className={`tempo-subnav-link ${tenantSubTab === 'calculator' ? 'active' : ''}`}
                  onClick={() => setTenantSubTab('calculator')}
                >
                  Calculator
                </button>
              </>
            )}

            {portalMode === 'landlord' && (
              <>
                <button
                  type="button"
                  className={`tempo-subnav-link ${landlordSubTab === 'dashboard' ? 'active' : ''}`}
                  onClick={() => setLandlordSubTab('dashboard')}
                >
                  Create &amp; Manage Leases
                </button>
                <button
                  type="button"
                  className={`tempo-subnav-link ${landlordSubTab === 'calculator' ? 'active' : ''}`}
                  onClick={() => setLandlordSubTab('calculator')}
                >
                  Yield Calculator
                </button>
              </>
            )}
          </nav>
        </div>

        <div className="tempo-nav-right">
          {/* Always Available Top-Right Account Section */}
          <button
            type="button"
            className="tempo-account-btn"
            onClick={() => setIsAccountModalOpen(true)}
            title="Manage Profile, Picture & Account"
          >
            <div
              className="tempo-account-avatar"
              style={{
                backgroundImage: userAvatar ? `url(${userAvatar})` : 'none',
              }}
            >
              {!userAvatar && (userName ? userName.slice(0, 2).toUpperCase() : 'ER')}
            </div>
            <span className="tempo-account-name">{userName}</span>
            <span className="tempo-nav-dot" style={{ background: '#22c55e' }} />
          </button>

          {/* Direct Navbar Log Out Option */}
          <button
            type="button"
            className="tempo-nav-logout-btn"
            onClick={handleLogout}
            title="Exit session and return to login"
          >
            Log Out
          </button>

          {/* Network Indicator (Click to Switch to Anvil) */}
          <button
            type="button"
            className="tempo-network-chip"
            onClick={handleSwitchToAnvil}
            title="Click to force MetaMask to switch to Anvil Local (31337)"
            style={{ cursor: 'pointer', background: 'none', border: '1px solid var(--border)' }}
          >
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
          </button>

          {/* Custom Protected Wallet Connect Button */}
          <CustomConnectWallet label="Connect Wallet" />
        </div>
      </header>

      {/* MAIN VIEW CONTENT */}
      <main>
        {/* VIEW 1: THE TWO PORTAL SELECTION BOXES (WHEN IN HUB MODE) */}
        {portalMode === 'hub' && hubSubTab === 'hub' && (
          <PortalSelectionBoxes
            userName={userName}
            onSelectPortal={handleSelectPortal}
          />
        )}

        {/* VIEW 2: TENANT PORTAL PAGES (ONLY VISIBLE WHEN IN TENANT MODE) */}
        {portalMode === 'tenant' && tenantSubTab === 'leases' && (
          <section className="tempo-workspace-container">
            <div className="tempo-nav-breadcrumb-bar">
              <div className="tempo-breadcrumbs">
                <button
                  type="button"
                  className="tempo-breadcrumb-item"
                  onClick={() => {
                    setPortalMode('hub');
                    setHubSubTab('hub');
                  }}
                >
                  <span>Hub</span>
                </button>
                <span className="tempo-breadcrumb-sep">/</span>
                <span className="tempo-breadcrumb-item" style={{ cursor: 'default' }}>
                  <span>Tenant Portal</span>
                </span>
                <span className="tempo-breadcrumb-sep">/</span>
                <span className="tempo-breadcrumb-active">Rental Agreements</span>
              </div>
              <div className="tempo-current-role-badge">
                <span className="tempo-role-dot" />
                <span>Tenant Mode</span>
              </div>
            </div>
            <TenantLeaseDashboard
              onViewPassport={() => setTenantSubTab('passport')}
            />
          </section>
        )}

        {portalMode === 'tenant' && tenantSubTab === 'passport' && (
          <section className="tempo-workspace-container">
            <div className="tempo-nav-breadcrumb-bar">
              <div className="tempo-breadcrumbs">
                <button
                  type="button"
                  className="tempo-breadcrumb-item"
                  onClick={() => {
                    setPortalMode('hub');
                    setHubSubTab('hub');
                  }}
                >
                  <span>Hub</span>
                </button>
                <span className="tempo-breadcrumb-sep">/</span>
                <button
                  type="button"
                  className="tempo-breadcrumb-item"
                  onClick={() => setTenantSubTab('leases')}
                >
                  <span>Tenant Agreements</span>
                </button>
                <span className="tempo-breadcrumb-sep">/</span>
                <span className="tempo-breadcrumb-active">Soulbound Credit Passport</span>
              </div>
              <div className="tempo-current-role-badge">
                <span className="tempo-role-dot" />
                <span>Tenant Mode</span>
              </div>
            </div>
            <ReputationShowcase
              onBack={() => setTenantSubTab('leases')}
            />
          </section>
        )}

        {/* VIEW 3: PROPERTY OWNER PORTAL PAGES (ONLY VISIBLE WHEN IN OWNER MODE) */}
        {portalMode === 'landlord' && landlordSubTab === 'dashboard' && (
          <section className="tempo-workspace-container">
            <div className="tempo-nav-breadcrumb-bar">
              <div className="tempo-breadcrumbs">
                <button
                  type="button"
                  className="tempo-breadcrumb-item"
                  onClick={() => {
                    setPortalMode('hub');
                    setHubSubTab('hub');
                  }}
                >
                  <span>Hub</span>
                </button>
                <span className="tempo-breadcrumb-sep">/</span>
                <span className="tempo-breadcrumb-item" style={{ cursor: 'default' }}>
                  <span>Property Owner</span>
                </span>
                <span className="tempo-breadcrumb-sep">/</span>
                <span className="tempo-breadcrumb-active">Lease Creation &amp; Management</span>
              </div>
              <div className="tempo-current-role-badge">
                <span className="tempo-role-dot owner" />
                <span>Property Owner Mode</span>
              </div>
            </div>
            <LandlordLeaseCreation
              onLeaseCreated={() => {
                // Keep active
              }}
            />
          </section>
        )}

        {/* VIEW 4: CALCULATOR (ACCESSIBLE IN ANY MODE WITH DEDICATED RETURN) */}
        {((portalMode === 'hub' && hubSubTab === 'calculator') ||
          (portalMode === 'tenant' && tenantSubTab === 'calculator') ||
          (portalMode === 'landlord' && landlordSubTab === 'calculator')) && (
            <section className="tempo-workspace-container">
              <div className="tempo-nav-breadcrumb-bar">
                <div className="tempo-breadcrumbs">
                  <button
                    type="button"
                    className="tempo-breadcrumb-item"
                    onClick={() => {
                      if (portalMode === 'tenant') setTenantSubTab('leases');
                      else if (portalMode === 'landlord') setLandlordSubTab('dashboard');
                      else setHubSubTab('hub');
                    }}
                  >
                    <span>← Return to {portalMode === 'tenant' ? 'Tenant Dashboard' : portalMode === 'landlord' ? 'Owner Dashboard' : 'Portal Selection'}</span>
                  </button>
                  <span className="tempo-breadcrumb-sep">/</span>
                  <span className="tempo-breadcrumb-active">Escrow &amp; Yield Calculator</span>
                </div>
                <div className="tempo-current-role-badge">
                  <span className="tempo-role-dot" style={{ background: '#38bdf8' }} />
                  <span>FinTech Simulator</span>
                </div>
              </div>

              <div className="tempo-calculator-card" style={{ maxWidth: '800px', margin: '20px auto 40px' }}>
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
                    <div className="calc-pillar-val">7-Day Time-Lock Guarantee</div>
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
                        <strong>$0.00 (Free for Tenants)</strong>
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
              </div>
            </section>
          )}
      </main>
    </div>
  );
}

export default App;
