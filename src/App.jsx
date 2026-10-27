import { useState } from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount, useBalance, useChainId } from 'wagmi';
import './App.css';
import LandlordLeaseCreation from './components/LandlordLeaseCreation';
import TenantLeaseDashboard from './components/TenantLeaseDashboard';
import ReputationShowcase from './components/ReputationShowcase';

const ANVIL_CHAIN_ID = 31337;
const SEPOLIA_CHAIN_ID = 11155111;

function App() {
  const [activeTab, setActiveTab] = useState('overview');

  const { address, isConnected } = useAccount();
  const chainId = useChainId();

  const { data: balance, isLoading: balanceLoading, isError: balanceError } =
    useBalance({
      address,
      query: {
        enabled: Boolean(address),
      },
    });

  const isAnvil = chainId === ANVIL_CHAIN_ID;
  const isSepolia = chainId === SEPOLIA_CHAIN_ID;
  const isSupportedNetwork = isAnvil || isSepolia;

  const networkName = isAnvil
    ? 'Anvil Local'
    : isSepolia
      ? 'Sepolia'
      : isConnected
        ? `Unsupported network (${chainId})`
        : 'Not connected';

  const navigation = [
    { id: 'overview', label: 'Overview' },
    { id: 'landlord', label: 'Landlord Portal' },
    { id: 'tenant', label: 'Tenant Portal' },
    { id: 'reputation', label: 'Reputation' },
  ];

  return (
    <div className="app">
      <header className="navbar">
        <a
          href="#home"
          className="brand"
          onClick={() => setActiveTab('overview')}
        >
          <span className="brand-icon">B</span>
          <span>BondFlow</span>
        </a>

        <nav className="nav-links">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-link ${
                activeTab === item.id ? 'active' : ''
              }`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="wallet-area">
          <ConnectButton />
        </div>
      </header>

      <main className="main-content" id="home">
        <section className="hero-section">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="status-dot"></span>
              SMART RENTAL MANAGEMENT
            </div>

            <h1>
              Rentals made
              <br />
              <span>simple and secure.</span>
            </h1>

            <p className="hero-description">
              Manage rental agreements, build tenant reputation, and
              simplify security deposits with blockchain technology.
            </p>

            <div className="hero-actions">
              <button
                className="primary-button"
                onClick={() => setActiveTab('landlord')}
              >
                Explore Landlord Portal <span>→</span>
              </button>

              <button
                className="secondary-button"
                onClick={() => setActiveTab('tenant')}
              >
                Explore Tenant Portal
              </button>
            </div>

            <div className="trust-line">
              <span className="trust-check">✓</span>
              Transparent transactions
              <span className="trust-divider">·</span>
              <span className="trust-check">✓</span>
              Blockchain-powered
            </div>
          </div>

          <div className="hero-visual">
            <div className="visual-glow"></div>

            <div className="floating-card card-top">
              <span className="mini-icon purple">✦</span>
              <div>
                <strong>Secure deposits</strong>
                <small>Smart contract powered</small>
              </div>
            </div>

            <div className="dashboard-card">
              <div className="dashboard-heading">
                <div>
                  <span className="small-label">YOUR RENTAL DASHBOARD</span>
                  <h3>Welcome to BondFlow</h3>
                </div>
                <span className="dashboard-symbol">B</span>
              </div>

              <div className="dashboard-divider"></div>

              <div className="dashboard-stat">
                <div className="stat-icon">▤</div>
                <div>
                  <small>Rental management</small>
                  <strong>One simple platform</strong>
                </div>
                <span className="stat-arrow">→</span>
              </div>

              <div className="dashboard-stat">
                <div className="stat-icon green">✓</div>
                <div>
                  <small>Digital security</small>
                  <strong>Blockchain-enabled</strong>
                </div>
                <span className="stat-arrow">→</span>
              </div>

              <div className="dashboard-stat">
                <div className="stat-icon orange">★</div>
                <div>
                  <small>Tenant reputation</small>
                  <strong>Trust that follows you</strong>
                </div>
                <span className="stat-arrow">→</span>
              </div>

              <div className="dashboard-footer">
                <span className="status-dot"></span>
                Your rental journey starts here
              </div>
            </div>

            <div className="floating-card card-bottom">
              <div className="avatar-stack">
                <span>L</span>
                <span>T</span>
              </div>
              <div>
                <strong>Built for both sides</strong>
                <small>Landlords &amp; tenants</small>
              </div>
            </div>
          </div>
        </section>

        {/* Network status and guidance */}
        <section
          className={`network-status ${
            !isConnected
              ? 'network-disconnected'
              : !isSupportedNetwork
                ? 'network-error'
                : isAnvil
                  ? 'network-local'
                  : 'network-testnet'
          }`}
          aria-live="polite"
        >
          <div className="network-status-indicator">
            <span className="network-status-dot"></span>
          </div>

          <div className="network-status-content">
            <strong>
              {!isConnected
                ? 'Wallet not connected'
                : !isSupportedNetwork
                  ? 'Unsupported network'
                  : `Connected to ${networkName}`}
            </strong>

            <p>
              {!isConnected
                ? 'Connect your wallet to check the active blockchain network.'
                : !isSupportedNetwork
                  ? `Your wallet is on chain ID ${chainId}. Switch to Anvil Local (31337) for the currently configured contracts.`
                  : isAnvil
                    ? 'Your local BondFlow contracts are configured for this network.'
                    : 'Sepolia is supported by the wallet configuration, but the currently configured contract addresses are for Anvil Local. Do not use contract actions on Sepolia until the contracts are deployed and configured there.'}
            </p>
          </div>

          {isConnected && !isSupportedNetwork && (
            <span className="network-status-label">WRONG NETWORK</span>
          )}
        </section>

        {/* Wallet information */}
        <section className="wallet-section">
          <div className="section-heading">
            <div>
              <span className="small-label">WEB3 CONNECTION</span>
              <h2>Your wallet</h2>
            </div>

            <span className="connection-badge">
              <span className="status-dot"></span>
              {isConnected ? 'Connected' : 'Not connected'}
            </span>
          </div>

          {isConnected ? (
            <div className="wallet-details">
              <div className="wallet-detail">
                <span className="detail-label">Wallet address</span>
                <strong className="address-text">
                  {address?.slice(0, 8)}...{address?.slice(-6)}
                </strong>
              </div>

              <div className="wallet-detail">
                <span className="detail-label">Network</span>
                <strong>{networkName}</strong>
              </div>

              <div className="wallet-detail">
                <span className="detail-label">Wallet balance</span>
                <strong>
                  {balanceLoading
                    ? 'Loading...'
                    : balanceError
                      ? 'Balance unavailable'
                      : balance
                        ? `${Number(balance.formatted).toFixed(4)} ${balance.symbol}`
                        : 'Balance unavailable'}
                </strong>
              </div>

              <p className="wallet-note">
                {isAnvil
                  ? 'Your wallet is connected to the local development blockchain.'
                  : isSepolia
                    ? 'Your wallet is connected to Sepolia. Verify contract deployment before using contract features.'
                    : 'Switch to a supported network to use BondFlow contract features.'}
              </p>
            </div>
          ) : (
            <div className="wallet-empty">
              <div className="wallet-empty-icon">◎</div>
              <div>
                <h3>Connect your wallet to get started</h3>
                <p>
                  Connect a supported wallet to view your address and balance.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Overview */}
        {activeTab === 'overview' && (
          <section className="portal-section">
            <div className="section-heading">
              <div>
                <span className="small-label">EXPLORE THE PLATFORM</span>
                <h2>Everything you need for renting</h2>
              </div>
            </div>

            <div className="portal-grid">
              <PortalCard
                icon="▤"
                category="FOR PROPERTY OWNERS"
                title="Landlord Portal"
                description="Manage properties, track rental agreements, and oversee security deposits."
                features={[
                  'Property management',
                  'Rental agreement tracking',
                  'Deposit management',
                ]}
                buttonText="Open Landlord Portal"
                onClick={() => setActiveTab('landlord')}
              />

              <PortalCard
                icon="◉"
                category="FOR RENTERS"
                title="Tenant Portal"
                description="View rental information, track deposits, and build your rental reputation."
                features={[
                  'Rental information',
                  'Deposit visibility',
                  'Reputation profile',
                ]}
                buttonText="Open Tenant Portal"
                onClick={() => setActiveTab('tenant')}
              />

              <PortalCard
                icon="★"
                category="TRUST & TRANSPARENCY"
                title="Reputation Showcase"
                description="Explore how a transparent reputation system can help build trust between renters and landlords."
                features={[
                  'Reputation profiles',
                  'Rental history',
                  'Trust indicators',
                ]}
                buttonText="Explore Reputation"
                onClick={() => setActiveTab('reputation')}
              />
            </div>
          </section>
        )}

        {/* Landlord portal */}
        {activeTab === 'landlord' && (
          <section className="portal-section">
            <button
              className="back-button"
              onClick={() => setActiveTab('overview')}
            >
              ← Back to overview
            </button>

            <span className="small-label">PROPERTY OWNER WORKSPACE</span>
            <h2>Landlord Portal</h2>
            <p className="portal-intro">
              Your starting point for managing rental properties and security deposits.
            </p>

            <div className="portal-grid">
              <InfoCard
                icon="▤"
                title="Properties"
                description="The property management interface will be added here."
              />
              <InfoCard
                icon="⌑"
                title="Rental Agreements"
                description="View and manage rental agreements as the contract integration is implemented."
              />
              <InfoCard
                icon="◉"
                title="Security Deposits"
                description="Deposit tracking and smart contract interactions will be integrated here."
              />
              <LandlordLeaseCreation />
            </div>
          </section>
        )}

        {/* Tenant portal */}
        {activeTab === 'tenant' && (
          <section className="portal-section">
            <button
              className="back-button"
              onClick={() => setActiveTab('overview')}
            >
              ← Back to overview
            </button>

            <span className="small-label">RENTER WORKSPACE</span>
            <h2>Tenant Portal</h2>
            <p className="portal-intro">
              A single place to view rental information and your reputation.
            </p>

            <TenantLeaseDashboard />
          </section>
        )}

        {/* Reputation showcase */}
        {activeTab === 'reputation' && (
          <section className="portal-section">
            <button
              className="back-button"
              onClick={() => setActiveTab('overview')}
            >
              ← Back to overview
            </button>

            <span className="small-label">TRUST &amp; TRANSPARENCY</span>
            <h2>Reputation Showcase</h2>
            <p className="portal-intro">
              A foundation for portable, transparent tenant reputation powered by blockchain technology.
            </p>

            <ReputationShowcase />
          </section>
        )}

        {/* Feature strip */}
        <section className="feature-strip">
          <div>
            <span className="feature-icon">◉</span>
            <div>
              <strong>Secure by design</strong>
              <p>Designed around smart contracts.</p>
            </div>
          </div>

          <div>
            <span className="feature-icon">✦</span>
            <div>
              <strong>Transparent records</strong>
              <p>Make rental information easier to track.</p>
            </div>
          </div>

          <div>
            <span className="feature-icon">★</span>
            <div>
              <strong>Reputation matters</strong>
              <p>Build trust between renters and owners.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <a
          href="#home"
          className="brand footer-brand"
          onClick={() => setActiveTab('overview')}
        >
          <span className="brand-icon">B</span>
          <span>BondFlow</span>
        </a>
        <p>Making rental experiences simpler and more transparent.</p>
        <span>© 2026 BondFlow</span>
      </footer>
    </div>
  );
}

function PortalCard({
  icon,
  category,
  title,
  description,
  features,
  buttonText,
  onClick,
}) {
  return (
    <article className="portal-card">
      <div className="portal-icon">{icon}</div>
      <span className="small-label">{category}</span>
      <h3>{title}</h3>
      <p>{description}</p>

      <ul className="feature-list">
        {features.map((feature) => (
          <li key={feature}>
            <span>✓</span> {feature}
          </li>
        ))}
      </ul>

      <button className="portal-button" onClick={onClick}>
        {buttonText} <span>→</span>
      </button>
    </article>
  );
}

function InfoCard({ icon, title, description }) {
  return (
    <article className="portal-card info-card">
      <div className="portal-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="coming-soon">COMING SOON</span>
    </article>
  );
}

export default App;