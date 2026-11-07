import { useState, useEffect, useRef } from 'react';
import { useAccount, useBalance, useChainId } from 'wagmi';
import { fundAddressWithAnvilEth, ANVIL_DEV_ACCOUNTS } from '../utils/anvilFaucet';

export default function AccountProfileModal({
  isOpen,
  onClose,
  userName,
  userAvatar,
  onUpdateProfile,
  onLogout,
  onDeleteAccount,
}) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const fileInputRef = useRef(null);

  const { data: balance } = useBalance({
    address,
    query: {
      enabled: Boolean(address),
    },
  });

  const [name, setName] = useState(userName || 'Elena Ramos');
  const [avatar, setAvatar] = useState(userAvatar || '');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [funding, setFunding] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [faucetSuccess, setFaucetSuccess] = useState('');

  const handleClaimFaucet = async () => {
    if (!address) return;
    setFunding(true);
    setFaucetSuccess('');
    try {
      await fundAddressWithAnvilEth(address, 10000);
      setFaucetSuccess('10,000 ETH successfully added to this wallet.');
      setTimeout(() => setFaucetSuccess(''), 5000);
    } catch (err) {
      alert(err.message || 'Failed to fund wallet on Anvil');
    } finally {
      setFunding(false);
    }
  };

  const handleCopy = (text, label) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(''), 2500);
    }
  };

  useEffect(() => {
    if (userName) setName(userName);
    if (userAvatar) setAvatar(userAvatar);
  }, [userName, userAvatar]);

  if (!isOpen) return null;

  const displayAddress = address || '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
  const formattedBalance = balance
    ? `${Number(balance.formatted).toFixed(4)} ${balance.symbol}`
    : '0.0000 ETH';

  // Handle profile image upload
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('Please choose an image under 2MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setAvatar(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    onUpdateProfile({
      name: name.trim() || 'Elena Ramos',
      avatar: avatar || '',
    });
    onClose();
  };

  const handleUserLogout = () => {
    onLogout();
    onClose();
  };

  const handleDelete = () => {
    onDeleteAccount();
    onClose();
  };

  return (
    <div
      className="onboarding-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-profile-title"
    >
      <div className="onboarding-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
        {/* Header */}
        <div className="onboarding-header">
          <div className="onboarding-header-left">
            <span className="onboarding-pill">ACCOUNT SETTINGS</span>
            <h2 id="account-profile-title" className="onboarding-title">
              User Profile &amp; Web3 Identity
            </h2>
          </div>
          <button
            type="button"
            className="onboarding-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div className="onboarding-body" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Avatar Section */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div
              style={{
                width: '70px',
                height: '70px',
                borderRadius: '50%',
                background: avatar ? `url(${avatar}) center/cover no-repeat` : 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                fontWeight: 700,
                color: '#ffffff',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {!avatar && (name ? name.slice(0, 2).toUpperCase() : 'ER')}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Profile Picture
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-pill)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  Upload Picture
                </button>

                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar('')}
                    style={{
                      padding: '6px 12px',
                      fontSize: '12px',
                      background: 'none',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: 'var(--radius-pill)',
                      color: 'var(--danger)',
                      cursor: 'pointer',
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleImageUpload}
              />
              <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                JPG, PNG or GIF up to 2MB.
              </span>
            </div>
          </div>

          {/* Form Fields */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label
                htmlFor="profile-name"
                style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '6px' }}
              >
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Elena Ramos"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  background: 'var(--bg-base)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  color: '#ffffff',
                  fontSize: '13.5px',
                  outline: 'none',
                }}
              />
            </div>

            {/* Wallet Details */}
            <div
              style={{
                padding: '12px 16px',
                background: 'var(--bg-base)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Linked Web3 Wallet
                </span>
                <span style={{ fontSize: '11px', color: isConnected ? '#22c55e' : 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  {isConnected ? 'Connected' : 'Simulated Account'}
                </span>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                {displayAddress}
              </span>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--text-secondary)', borderTop: '1px solid var(--border-hairline)', paddingTop: '6px' }}>
                <span>Balance: {formattedBalance}</span>
                <span>Chain ID: {chainId || 31337}</span>
              </div>

              {/* Faucet action for Anvil */}
              {isConnected && (
                <div style={{ marginTop: '4px', paddingTop: '8px', borderTop: '1px dashed var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Need local test gas?</span>
                    <button
                      type="button"
                      onClick={handleClaimFaucet}
                      disabled={funding}
                      style={{
                        padding: '4px 12px',
                        fontSize: '11.5px',
                        background: '#10b981',
                        border: 'none',
                        borderRadius: 'var(--radius-pill)',
                        color: '#ffffff',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      {funding ? 'Crediting...' : 'Claim 10,000 ETH'}
                    </button>
                  </div>
                  {faucetSuccess && (
                    <span style={{ fontSize: '11.5px', color: '#22c55e' }}>{faucetSuccess}</span>
                  )}
                </div>
              )}
            </div>

            {/* Anvil Pre-Funded Test Accounts Reference */}
            <div
              style={{
                padding: '12px 14px',
                background: 'rgba(37, 99, 235, 0.08)',
                border: '1px solid rgba(37, 99, 235, 0.25)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#60a5fa' }}>
                  Anvil Pre-Funded Dev Accounts (10,000 ETH each)
                </span>
                <span style={{ fontSize: '10.5px', color: 'var(--text-tertiary)' }}>
                  Click to copy private key
                </span>
              </div>

              {/* Landlord Dev Key */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'rgba(0,0,0,0.25)',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                }}
              >
                <div>
                  <span style={{ color: '#93c5fd', fontWeight: 500 }}>Landlord (Acc 0): </span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                    {ANVIL_DEV_ACCOUNTS.landlord.address.slice(0, 8)}...{ANVIL_DEV_ACCOUNTS.landlord.address.slice(-6)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(ANVIL_DEV_ACCOUNTS.landlord.privateKey, 'landlord')}
                  style={{
                    background: 'none',
                    border: '1px solid #3b82f6',
                    color: '#60a5fa',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    fontSize: '10.5px',
                    cursor: 'pointer',
                  }}
                >
                  {copiedKey === 'landlord' ? 'Copied' : 'Copy Key'}
                </button>
              </div>

              {/* Tenant Dev Key */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'rgba(0,0,0,0.25)',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                }}
              >
                <div>
                  <span style={{ color: '#86efac', fontWeight: 500 }}>Tenant (Acc 1): </span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                    {ANVIL_DEV_ACCOUNTS.tenant.address.slice(0, 8)}...{ANVIL_DEV_ACCOUNTS.tenant.address.slice(-6)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(ANVIL_DEV_ACCOUNTS.tenant.privateKey, 'tenant')}
                  style={{
                    background: 'none',
                    border: '1px solid #22c55e',
                    color: '#86efac',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    fontSize: '10.5px',
                    cursor: 'pointer',
                  }}
                >
                  {copiedKey === 'tenant' ? 'Copied' : 'Copy Key'}
                </button>
              </div>

              <span style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', lineHeight: 1.3 }}>
                <em>Note: If you see "Internal JSON-RPC error" in MetaMask, open MetaMask → Settings → Advanced → <strong>Clear activity tab data</strong>.</em>
              </span>
            </div>
          </div>

          {/* Account Actions Section */}
          <div
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-base)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong style={{ fontSize: '12.5px', color: 'var(--text-primary)', display: 'block' }}>
                  Log Out of Session
                </strong>
                <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                  Exit your current session and return to the login screen.
                </span>
              </div>
              <button
                type="button"
                onClick={handleUserLogout}
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-pill)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Log Out
              </button>
            </div>

            <div style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: '10px' }}>
              <div>
                <strong style={{ fontSize: '12.5px', color: 'var(--danger)', display: 'block' }}>
                  Delete Account Profile
                </strong>
                <p style={{ margin: '3px 0 8px', fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                  Clears all local stored credentials and profile data.
                </p>
              </div>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  style={{
                    padding: '5px 12px',
                    fontSize: '11.5px',
                    background: 'none',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    color: 'var(--danger)',
                    borderRadius: 'var(--radius-pill)',
                    cursor: 'pointer',
                  }}
                >
                  Delete Account Data
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={handleDelete}
                    style={{
                      padding: '5px 12px',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      background: 'var(--danger)',
                      border: '1px solid var(--danger)',
                      color: '#ffffff',
                      borderRadius: 'var(--radius-pill)',
                      cursor: 'pointer',
                    }}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    style={{
                      padding: '5px 10px',
                      fontSize: '11.5px',
                      background: 'none',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)',
                      borderRadius: 'var(--radius-pill)',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 28px',
            borderTop: '1px solid var(--border-hairline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
            background: 'var(--bg-elevated)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 16px',
              fontSize: '12.5px',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-pill)',
              cursor: 'pointer',
              background: 'none',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            style={{
              padding: '8px 20px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: '#000000',
              background: '#ffffff',
              border: '1px solid #ffffff',
              borderRadius: 'var(--radius-pill)',
              cursor: 'pointer',
            }}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
