import { useState } from 'react';
import { useAccount } from 'wagmi';
import BrandLogo from './BrandLogo';
import CustomConnectWallet from './CustomConnectWallet';

export default function LoginPage({ onLogin, onDemoLogin }) {
  const { address, isConnected } = useAccount();
  const [name, setName] = useState('Elena Ramos');

  const handleRegularLogin = (e) => {
    e.preventDefault();
    onLogin(name.trim() || 'Elena Ramos');
  };

  return (
    <div className="login-page-container">
      <div className="login-bg-glow" />

      <div className="login-card">
        {/* Brand */}
        <div className="login-brand-header">
          <BrandLogo />
          <span className="login-badge">FINTECH PROTOCOL</span>
        </div>

        <h1 className="login-title">
          Sign In to BondFlow
        </h1>

        <p className="login-subtitle">
          Autonomous tenancy bond escrow with live price protection, tamper-proof condition seals, and automated refunds.
        </p>

        {/* Login Form */}
        <form onSubmit={handleRegularLogin} className="login-form">
          <div className="login-input-group">
            <label htmlFor="login-name" className="login-label">
              Display Name
            </label>
            <input
              id="login-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Elena Ramos"
              className="login-input"
              required
            />
          </div>

          {/* Wallet Connection Strip */}
          <div className="login-wallet-strip">
            <div className="login-wallet-info">
              <span
                className="login-wallet-status-dot"
                style={{ background: isConnected ? '#22c55e' : '#6b7280' }}
              />
              <span className="login-wallet-text">
                {isConnected && address
                  ? `Wallet: ${address.slice(0, 6)}...${address.slice(-4)}`
                  : 'MetaMask connection (optional for demo)'}
              </span>
            </div>
            <CustomConnectWallet label="Connect Wallet" />
          </div>

          {/* Submit Action */}
          <button type="submit" className="login-btn-primary">
            <span>Enter Account &amp; Dashboards</span>
          </button>
        </form>

        <div className="login-divider">
          <span>OR DEMO SESSION</span>
        </div>

        {/* Demo Login (No emojis, no lightning) */}
        <button
          type="button"
          onClick={onDemoLogin}
          className="login-btn-demo"
          title="Instant access with pre-configured demo account"
        >
          <span>Launch Demo Session (Elena Ramos)</span>
        </button>

        {/* Rubric footer strip */}
        <div className="login-card-footer">
          <span>Problem Statements 7 &amp; 8</span>
          <span>•</span>
          <span>Chainlink Oracles</span>
          <span>•</span>
          <span>Soulbound Tokens</span>
        </div>
      </div>
    </div>
  );
}
