export default function PortalSelectionBoxes({
  userName,
  onSelectPortal,
}) {
  return (
    <section className="portal-hub-section">
      <div className="portal-hub-header">
        <span className="portal-hub-pill">UNIFIED ACCOUNT HUB</span>
        <h1 className="portal-hub-title">
          Welcome back, {userName || 'Elena Ramos'}
        </h1>
        <p className="portal-hub-subtitle">
          Your account has unified access to both renter and property owner protocols. Select a portal to begin.
        </p>
      </div>

      {/* The Two Main Boxes */}
      <div className="portal-boxes-grid">
        {/* Box 1: Renter Portal */}
        <article
          className="portal-box-card"
          onClick={() => onSelectPortal('tenant')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectPortal('tenant')}
        >
          <div className="portal-box-top">
            <span className="portal-box-tag">TENANCY PORTAL</span>
            <span className="portal-box-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </span>
          </div>

          <h2 className="portal-box-title">Renter Portal</h2>
          <p className="portal-box-desc">
            Review lease terms, lock escrow with live oracle pricing, pay monthly rent, and build on-chain credit.
          </p>

          <div className="portal-box-features">
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>Chainlink dynamic USD/ETH deposit lock</span>
            </div>
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>Client-side SHA-256 condition seal check</span>
            </div>
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>7-day automated refund guarantee (120s demo)</span>
            </div>
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>5% APY yield vault return on clean checkout</span>
            </div>
          </div>

          <div className="portal-box-footer">
            <button
              type="button"
              className="portal-box-btn portal-box-btn-primary"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPortal('tenant');
              }}
            >
              <span>Enter Renter Dashboard</span>
              <span style={{ fontSize: '14px', marginLeft: '4px' }}>→</span>
            </button>
          </div>
        </article>

        {/* Box 2: Property Owner Portal */}
        <article
          className="portal-box-card"
          onClick={() => onSelectPortal('landlord')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onSelectPortal('landlord')}
        >
          <div className="portal-box-top">
            <span className="portal-box-tag">LANDLORD PROTOCOL</span>
            <span className="portal-box-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 3v18" />
                <path d="M14 9h4" />
                <path d="M14 15h4" />
              </svg>
            </span>
          </div>

          <h2 className="portal-box-title">Property Owner Portal</h2>
          <p className="portal-box-desc">
            Create USD-pegged leases, record SHA-256 walkthrough video proofs, and manage move-out inspection claims.
          </p>

          <div className="portal-box-features">
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>USD-denominated lease terms with live Chainlink peg</span>
            </div>
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>Web Crypto SHA-256 condition video anchoring</span>
            </div>
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>One-click 100% deposit refund approval</span>
            </div>
            <div className="portal-feature-row">
              <span className="portal-feature-dot" />
              <span>Itemized damage claim with photo evidence hash</span>
            </div>
          </div>

          <div className="portal-box-footer">
            <button
              type="button"
              className="portal-box-btn portal-box-btn-secondary"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPortal('landlord');
              }}
            >
              <span>Enter Property Owner Dashboard</span>
              <span style={{ fontSize: '14px', marginLeft: '4px' }}>→</span>
            </button>
          </div>
        </article>
      </div>

      {/* Auxiliary Quick Links Strip (Clean Typography, No Emojis) */}
      <div className="portal-aux-strip">
        <button
          type="button"
          className="portal-aux-card"
          onClick={() => onSelectPortal('passport')}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-tertiary)', letterSpacing: '0.6px' }}>
              REPUTATION MODULE
            </span>
            <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
              Renter Credit Passport
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              View on-chain rent payment streak &amp; Soulbound NFT badges
            </span>
          </div>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>Open →</span>
        </button>

        <button
          type="button"
          className="portal-aux-card"
          onClick={() => onSelectPortal('overview')}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--text-tertiary)', letterSpacing: '0.6px' }}>
              FINTECH SIMULATOR
            </span>
            <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
              Deposit Protection Calculator
            </strong>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Simulate 5% APY yield, fees, and real-time oracle rates
            </span>
          </div>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>Open →</span>
        </button>
      </div>
    </section>
  );
}
