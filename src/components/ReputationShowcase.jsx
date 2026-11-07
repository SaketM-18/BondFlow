import { useMemo, useState } from 'react';
import {
  useAccount,
  useChainId,
  useReadContract,
  useReadContracts,
} from 'wagmi';

import { anvil } from '../web3Config';
import { tenantReputationAbi } from '../tenantReputationAbi';
import { BOND_YIELD_VAULT_ADDRESS } from '../contracts/bondFlowConfig';

const NFT_ADDRESS = '0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0';

const TIER_CONFIG = {
  0: {
    name: 'Silver',
    color: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.25)',
    border: 'rgba(148, 163, 184, 0.4)',
    bg: 'linear-gradient(135deg, rgba(148, 163, 184, 0.12), rgba(71, 85, 105, 0.15))',
    discount: 'Standard Deposit',
    desc: 'Verified tenant with a clean checkout history.',
  },
  1: {
    name: 'Gold',
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.25)',
    border: 'rgba(251, 191, 36, 0.4)',
    bg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15), rgba(217, 119, 6, 0.15))',
    discount: '15% Deposit Reduction',
    desc: 'Trusted tenant with 6+ on-time monthly rent payments.',
  },
  2: {
    name: 'Platinum',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.3)',
    border: 'rgba(56, 189, 248, 0.45)',
    bg: 'linear-gradient(135deg, rgba(56, 189, 248, 0.15), rgba(124, 77, 255, 0.18))',
    discount: 'Fast-Track / Zero Deposit',
    desc: 'Elite credit profile with 12+ on-time payments. Premier trust tier.',
  },
};

/* Reusable card for reputation statistics */
function StatCard({ label, value, description }) {
  return (
    <article className="bf-stat-card" style={{
      padding: '20px 22px',
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      transition: 'all var(--transition-base)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="small-label" style={{ fontSize: '10px', color: 'var(--text-tertiary)', letterSpacing: '0.8px' }}>
          {label}
        </span>
      </div>

      <div style={{
        fontSize: '24px',
        fontWeight: 800,
        color: 'var(--text-primary)',
        letterSpacing: '-0.5px',
        fontFamily: 'var(--font-mono)',
      }}>
        {value}
      </div>

      <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: '12px', lineHeight: 1.5 }}>
        {description}
      </p>
    </article>
  );
}

export default function ReputationShowcase({ onBack }) {
  const { address, isConnected } = useAccount();
  const [showVaultInfo, setShowVaultInfo] = useState(false);
  const [copiedVault, setCopiedVault] = useState(false);

  const handleCopyVault = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(BOND_YIELD_VAULT_ADDRESS);
    setCopiedVault(true);
    setTimeout(() => setCopiedVault(false), 2000);
  };
  const chainId = useChainId();
  const correctNetwork = chainId === anvil.id;

  /*
   * Shared configuration for reading the NFT smart contract.
   */
  const contractConfig = useMemo(
    () => ({
      address: NFT_ADDRESS,
      abi: tenantReputationAbi,
      chainId: anvil.id,
    }),
    [],
  );

  /*
   * Read the NFT collection name.
   */
  const {
    data: collectionName,
    isLoading: nameLoading,
    error: nameError,
  } = useReadContract({
    ...contractConfig,
    functionName: 'name',
    query: {
      enabled: correctNetwork,
    },
  });

  /*
   * Read the NFT collection symbol.
   */
  const {
    data: collectionSymbol,
    error: symbolError,
  } = useReadContract({
    ...contractConfig,
    functionName: 'symbol',
    query: {
      enabled: correctNetwork,
    },
  });

  /*
   * Read the total number of minted reputation NFTs.
   */
  const {
    data: totalMinted,
    isLoading: totalLoading,
    error: totalError,
  } = useReadContract({
    ...contractConfig,
    functionName: 'totalMinted',
    query: {
      enabled: correctNetwork,
    },
  });

  /*
   * Check whether the connected wallet has a Prime Badge.
   */
  const {
    data: hasBadge,
    isLoading: badgeLoading,
    error: badgeError,
  } = useReadContract({
    ...contractConfig,
    functionName: 'hasPrimeBadge',
    args: [address],
    query: {
      enabled: correctNetwork && Boolean(address),
    },
  });

  /*
   * Find how many NFTs the connected wallet owns.
   */
  const {
    data: badgeBalance,
    isLoading: balanceLoading,
    error: balanceError,
  } = useReadContract({
    ...contractConfig,
    functionName: 'balanceOf',
    args: [address],
    query: {
      enabled: correctNetwork && Boolean(address),
    },
  });

  /*
   * Build a list of reads for every minted token.
   */
  const badgeHolderContracts = useMemo(() => {
    if (
      !correctNetwork ||
      totalMinted === undefined ||
      totalMinted === 0n
    ) {
      return [];
    }

    return Array.from(
      {
        length: Number(totalMinted),
      },
      (_, index) => ({
        ...contractConfig,
        functionName: 'badgeHolders',
        args: [BigInt(index + 1)],
      }),
    );
  }, [correctNetwork, totalMinted, contractConfig]);

  /*
   * Read the recorded holder of each minted badge.
   */
  const {
    data: badgeHolderResults,
    isLoading: holdersLoading,
    error: holdersError,
  } = useReadContracts({
    contracts: badgeHolderContracts,
    query: {
      enabled:
        correctNetwork &&
        Boolean(address) &&
        badgeHolderContracts.length > 0,
    },
  });

  /*
   * Identify the token ID that belongs to the connected wallet.
   */
  const tokenId = useMemo(() => {
    if (!address || !badgeHolderResults) {
      return undefined;
    }

    const index = badgeHolderResults.findIndex(
      (result) =>
        result.status === 'success' &&
        typeof result.result === 'string' &&
        result.result.toLowerCase() === address.toLowerCase(),
    );

    return index >= 0 ? BigInt(index + 1) : undefined;
  }, [address, badgeHolderResults]);

  /*
   * Read the lease ID associated with the tenant's actual badge.
   */
  const {
    data: leaseId,
    isLoading: leaseLoading,
  } = useReadContract({
    ...contractConfig,
    functionName: 'leaseIdOf',
    args: [tokenId ?? 0n],
    query: {
      enabled:
        correctNetwork &&
        tokenId !== undefined &&
        tokenId > 0n,
    },
  });

  /*
   * Read the on-time payment count recorded for this badge.
   */
  const {
    data: onTimePayments,
    isLoading: paymentsLoading,
  } = useReadContract({
    ...contractConfig,
    functionName: 'onTimePaymentsOf',
    args: [tokenId ?? 0n],
    query: {
      enabled:
        correctNetwork &&
        tokenId !== undefined &&
        tokenId > 0n,
    },
  });

  /*
   * Read the tier from the contract (0 = Silver, 1 = Gold, 2 = Platinum).
   */
  const {
    data: rawTier,
  } = useReadContract({
    ...contractConfig,
    functionName: 'getTier',
    args: [tokenId ?? 0n],
    query: {
      enabled:
        correctNetwork &&
        tokenId !== undefined &&
        tokenId > 0n,
    },
  });

  /*
   * Read the dynamic tokenURI containing Base64 JSON and SVG.
   */
  const {
    data: tokenUriData,
  } = useReadContract({
    ...contractConfig,
    functionName: 'tokenURI',
    args: [tokenId ?? 0n],
    query: {
      enabled:
        correctNetwork &&
        tokenId !== undefined &&
        tokenId > 0n,
    },
  });

  /*
   * Parse the token URI base64 payload to retrieve the dynamic on-chain SVG.
   */
  const parsedNftData = useMemo(() => {
    if (!tokenUriData || typeof tokenUriData !== 'string') return null;
    try {
      if (tokenUriData.startsWith('data:application/json;base64,')) {
        const base64Str = tokenUriData.replace('data:application/json;base64,', '');
        const jsonStr = window.atob(base64Str);
        return JSON.parse(jsonStr);
      }
    } catch (e) {
      console.error('Failed to parse tokenURI JSON', e);
    }
    return null;
  }, [tokenUriData]);

  const shortAddress = address
    ? `${address.slice(0, 8)}...${address.slice(-6)}`
    : 'Not connected';

  const tierIndex = rawTier !== undefined ? Number(rawTier) : 0;
  const currentTier = TIER_CONFIG[tierIndex] || TIER_CONFIG[0];

  /*
   * Display a clear network warning when on wrong network
   */
  if (isConnected && !correctNetwork) {
    return (
      <div className="reputation-showcase">
        <section className="bf-card" style={{ borderColor: 'var(--warning-muted)', background: 'var(--warning-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
            <div>
              <h3 style={{ margin: 0, color: 'var(--warning)', fontSize: '18px' }}>Switch to Anvil Local</h3>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                The reputation showcase connects to your local Anvil blockchain node. Switch your connected wallet to Anvil Local (Chain ID: 31337).
              </p>
            </div>
          </div>
          <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: '12px' }}>
            Current chain ID: <strong>{chainId}</strong>
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="reputation-showcase">
      {/* Hero header panel */}
      <section className="bf-card" style={{
        position: 'relative',
        overflow: 'hidden',
        border: '1px solid var(--border-accent)',
        background: 'linear-gradient(135deg, rgba(19, 25, 41, 0.95), rgba(15, 20, 36, 0.98))',
        boxShadow: 'var(--shadow-glow)',
      }}>
        <div style={{
          position: 'absolute',
          top: '-60px',
          right: '-40px',
          width: '320px',
          height: '320px',
          background: 'radial-gradient(circle, rgba(99, 102, 241, 0.15) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <span className="small-label">CREDIT PASSPORT / EIP-5192 SOULBOUND</span>
          {onBack && (
            <button
              type="button"
              className="bf-btn-outline"
              style={{ fontSize: '12px', padding: '6px 14px' }}
              onClick={onBack}
            >
              Back to Tenant Portal
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="small-label">SOULBOUND CREDENTIAL PROTOCOL</span>
              <span style={{
                fontSize: '10px',
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--accent-muted)',
                color: 'var(--accent-hover)',
                fontWeight: 700,
              }}>
                EIP-5192 NON-TRANSFERABLE
              </span>
            </div>

            <h2 style={{ margin: '6px 0', fontSize: '26px', fontWeight: 800, letterSpacing: '-0.5px' }}>
              {nameLoading ? 'Loading collection...' : (collectionName || 'BondFlow Prime Tenant')}
            </h2>

            <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '640px', lineHeight: 1.6 }}>
              A verifiable on-chain reputation token awarded upon completed lease checkouts with zero damage claims.
              Anchored with dynamic SVG metadata and immutable rental proofs.
            </p>
          </div>

          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '8px',
          }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(99, 102, 241, 0.12)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              color: 'var(--accent-hover)',
              fontSize: '12px',
              fontWeight: 700,
            }}>
              <span>Ticker:</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>{collectionSymbol || (symbolError ? 'Unavailable' : 'BFPT')}</span>
            </div>

            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
              {NFT_ADDRESS.slice(0, 10)}...{NFT_ADDRESS.slice(-8)}
            </span>
          </div>
        </div>

        {nameError && (
          <p role="alert" className="bf-alert bf-alert-warning" style={{ marginTop: '16px' }}>
            Unable to retrieve collection metadata. Ensure the Anvil node is active.
          </p>
        )}
      </section>

      {/* Wallet connection check */}
      {!isConnected ? (
        <section className="bf-card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 700 }}>Connect Wallet to View Reputation</h3>
          <p style={{ margin: '0 auto', maxWidth: '440px', color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.6 }}>
            Connect your Web3 wallet using the header button to check your Prime Tenant badge, credit tier, and on-time rental payments.
          </p>
        </section>
      ) : (
        <>
          {/* Reputation status card */}
          {badgeLoading ? (
            <section className="bf-card" style={{ padding: '32px', textAlign: 'center' }}>
              <p className="bf-alert-pending" style={{ margin: 0 }}>
                Querying on-chain reputation records from smart contract...
              </p>
            </section>
          ) : badgeError ? (
            <section className="bf-card" role="alert" style={{ borderColor: 'rgba(244, 63, 94, 0.3)', background: 'var(--danger-bg)' }}>
              <h3 style={{ color: 'var(--danger)', margin: '0 0 6px', fontSize: '16px' }}>Unable to Read Reputation</h3>
              <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '13px' }}>
                {badgeError.shortMessage || badgeError.message || 'Check that Anvil is running and the NFT contract is deployed.'}
              </p>
            </section>
          ) : hasBadge ? (
            /* Badge verified - render badge preview + on-chain SVG */
            <section className="bf-card" style={{
              border: `1px solid ${currentTier.border}`,
              background: currentTier.bg,
              boxShadow: `0 0 35px ${currentTier.glow}`,
              position: 'relative',
              overflow: 'hidden',
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '28px', alignItems: 'center' }}>
                {/* On-chain dynamic badge graphic */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  {parsedNftData?.image ? (
                    <div style={{
                      borderRadius: 'var(--radius-xl)',
                      overflow: 'hidden',
                      boxShadow: 'var(--shadow-lg)',
                      border: `2px solid ${currentTier.color}`,
                      maxWidth: '340px',
                      width: '100%',
                      aspectRatio: '1 / 1',
                      background: '#0a0e1a',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      <img
                        src={parsedNftData.image}
                        alt="BondFlow Prime Tenant On-Chain SVG"
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    </div>
                  ) : (
                    /* Fallback badge frame */
                    <div style={{
                      width: '100%',
                      maxWidth: '320px',
                      aspectRatio: '1 / 1',
                      borderRadius: 'var(--radius-xl)',
                      border: `2px solid ${currentTier.color}`,
                      background: 'radial-gradient(circle at 30% 30%, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.95))',
                      boxShadow: `0 8px 32px ${currentTier.glow}`,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '24px',
                      textAlign: 'center',
                      position: 'relative',
                    }}>
                      <span className="small-label" style={{ color: currentTier.color, fontSize: '11px', letterSpacing: '1px' }}>
                        BONDFLOW PRIME TENANT
                      </span>
                      <h3 style={{ margin: '8px 0', fontSize: '22px', fontWeight: 800, color: '#fff' }}>
                        {currentTier.name} Tier
                      </h3>
                      <div style={{
                        marginTop: '12px',
                        padding: '4px 12px',
                        borderRadius: 'var(--radius-full)',
                        background: 'rgba(255, 255, 255, 0.08)',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--text-secondary)',
                      }}>
                        Token #{tokenId !== undefined ? String(tokenId) : '-'}
                      </div>
                    </div>
                  )}

                  <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }} />
                    Generated 100% On-Chain via Base64 SVG
                  </span>
                </div>

                {/* Badge details column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 12px',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--success-muted)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      color: 'var(--success)',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}>
                      Verified On-Chain
                    </span>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 12px',
                      borderRadius: 'var(--radius-full)',
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: '1px solid var(--border)',
                      color: currentTier.color,
                      fontSize: '12px',
                      fontWeight: 700,
                    }}>
                      {currentTier.name} Tier
                    </span>
                  </div>

                  <h2 style={{ margin: '4px 0 0', fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Prime Tenant Badge Earned!
                  </h2>

                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.6 }}>
                    This wallet holds a non-transferable Soulbound NFT credential certifying an exemplary tenancy track record and zero dispute claims.
                  </p>

                  <div style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    display: 'grid',
                    gap: '10px',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>Rental Benefit:</span>
                      <strong style={{ color: 'var(--success)' }}>{currentTier.discount}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>Associated Lease:</span>
                      <strong style={{ fontFamily: 'var(--font-mono)' }}>#{leaseId !== undefined ? String(leaseId) : '-'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>On-Time Payments Recorded:</span>
                      <strong style={{ color: 'var(--accent-hover)' }}>{onTimePayments !== undefined ? String(onTimePayments) : '0'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>Custodian Wallet:</span>
                      <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{shortAddress}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            /* No badge yet */
            <section className="bf-card" style={{ padding: '32px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '18px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '280px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <span className="small-label">CREDENTIAL STATUS</span>
                    <span style={{
                      fontSize: '11px',
                      color: 'var(--text-tertiary)',
                      background: 'rgba(148, 163, 184, 0.08)',
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-full)',
                    }}>
                      Unclaimed
                    </span>
                  </div>
                  <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 700 }}>No Prime Tenant Badge Yet</h3>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.6 }}>
                    This wallet does not currently hold a Prime Tenant Soulbound NFT. You can earn this credential by completing a lease agreement on BondFlow and achieving a full deposit refund without damage deductions.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* ESCROW VAULT TRANSPARENCY CARD (WHERE MONEY IS STORED) */}
          <section className="bf-card" style={{
            background: '#0d1117',
            border: '1px solid #30363d',
            borderRadius: '8px',
            padding: '18px 22px',
            margin: '16px 0',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ color: '#58a6ff', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    On-Chain Escrow Vault: BondYieldVault.sol
                  </strong>
                  <span style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                    Non-Custodial Storage
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', color: '#8b949e', fontSize: '13px' }}>
                  <strong>Where money is stored:</strong> Security deposits are held on-chain by the ERC-4626 smart contract at <code style={{ color: '#f0f6fc' }}>{BOND_YIELD_VAULT_ADDRESS.slice(0, 8)}...{BOND_YIELD_VAULT_ADDRESS.slice(-6)}</code>, earning 5% APY.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="bf-btn-outline"
                  style={{ fontSize: '12px', padding: '6px 12px' }}
                  onClick={handleCopyVault}
                >
                  {copiedVault ? 'Copied Address' : 'Copy Vault Address'}
                </button>
                <button
                  type="button"
                  className="tempo-btn-primary"
                  style={{ fontSize: '12px', padding: '6px 14px' }}
                  onClick={() => setShowVaultInfo(!showVaultInfo)}
                >
                  <span>{showVaultInfo ? 'Hide Details' : 'View Vault Details'}</span>
                </button>
              </div>
            </div>

            {showVaultInfo && (
              <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #21262d' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                    <span style={{ fontSize: '11px', color: '#8b949e', display: 'block' }}>Contract Address</span>
                    <code style={{ fontSize: '12px', color: '#f0f6fc', fontFamily: 'var(--font-mono)', marginTop: '4px', display: 'block' }}>
                      {BOND_YIELD_VAULT_ADDRESS}
                    </code>
                  </div>
                  <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                    <span style={{ fontSize: '11px', color: '#8b949e', display: 'block' }}>Yield APY</span>
                    <span style={{ fontSize: '13px', color: '#22c55e', fontWeight: 600, marginTop: '4px', display: 'block' }}>
                      5.0% APY Compounding
                    </span>
                  </div>
                  <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                    <span style={{ fontSize: '11px', color: '#8b949e', display: 'block' }}>Custody Status</span>
                    <span style={{ fontSize: '12px', color: '#f0f6fc', marginTop: '4px', display: 'block' }}>
                      Locked On-Chain (Non-Custodial)
                    </span>
                  </div>
                </div>

                <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                  <span style={{ fontSize: '11.5px', color: '#8b949e', display: 'block', marginBottom: '4px' }}>
                    Cast CLI Verification Command:
                  </span>
                  <code style={{ fontSize: '11.5px', color: '#7ee787', fontFamily: 'var(--font-mono)', display: 'block', wordBreak: 'break-all' }}>
                    cast balance {BOND_YIELD_VAULT_ADDRESS} --rpc-url http://127.0.0.1:8545 --ether
                  </code>
                </div>
              </div>
            )}
          </section>

          {/* Key metrics grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            gap: '16px',
            margin: '8px 0',
          }}>
            <StatCard
              label="TOTAL BADGES ISSUED"
              value={totalLoading ? '...' : totalError ? 'N/A' : String(totalMinted ?? 0n)}
              description="Total Prime Tenant credentials minted across protocol."
            />
            <StatCard
              label="BADGES IN WALLET"
              value={balanceLoading ? '...' : balanceError ? 'N/A' : String(badgeBalance ?? 0n)}
              description="Soulbound NFTs held by your connected address."
            />
            <StatCard
              label="TOKEN IDENTIFIER"
              value={!hasBadge ? '-' : tokenId !== undefined ? `#${String(tokenId)}` : holdersLoading ? '...' : 'None'}
              description="Unique on-chain ERC-721 token index."
            />
            <StatCard
              label="SETTLED LEASE"
              value={!hasBadge ? '-' : leaseId !== undefined ? `#${String(leaseId)}` : leaseLoading ? '...' : 'None'}
              description="Origin lease ID validated at checkout."
            />
            <StatCard
              label="ON-TIME PAYMENTS"
              value={!hasBadge ? '-' : onTimePayments !== undefined ? String(onTimePayments) : paymentsLoading ? '...' : '0'}
              description="Smart contract confirmed monthly payments."
            />
          </div>

          {/* On-Chain Credit Tier Matrix */}
          <section className="bf-card" style={{ marginTop: '12px' }}>
            <div style={{ marginBottom: '20px' }}>
              <span className="small-label">CREDIT UNDERWRITING</span>
              <h3 style={{ margin: '6px 0 0', fontSize: '18px', fontWeight: 700 }}>
                On-Chain Reputation Tiers
              </h3>
              <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                Landlords query prospective tenant badges to offer lower security deposits and accelerated lease approval.
              </p>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: '16px',
            }}>
              {Object.entries(TIER_CONFIG).map(([key, tier]) => {
                const isActive = hasBadge && tierIndex === Number(key);
                return (
                  <div
                    key={key}
                    style={{
                      padding: '20px',
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--bg-elevated)',
                      border: isActive ? `2px solid ${tier.color}` : '1px solid var(--border)',
                      boxShadow: isActive ? `0 0 20px ${tier.glow}` : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      position: 'relative',
                    }}
                  >
                    {isActive && (
                      <span style={{
                        position: 'absolute',
                        top: '12px',
                        right: '12px',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-full)',
                        background: 'var(--success-muted)',
                        color: 'var(--success)',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                      }}>
                        Current Tier
                      </span>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: tier.color }}>
                          {tier.name}
                        </h4>
                        <small style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>
                          {key === '0' ? '0-5 Payments' : key === '1' ? '6-11 Payments' : '12+ Payments'}
                        </small>
                      </div>
                    </div>

                    <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '12px', lineHeight: 1.6 }}>
                      {tier.desc}
                    </p>

                    <div style={{
                      marginTop: 'auto',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(255, 255, 255, 0.04)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '11px',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}>
                      <span>Benefit:</span>
                      <span style={{ color: 'var(--accent-hover)' }}>{tier.discount}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Lookup status messages */}
          {hasBadge && holdersError && (
            <p role="alert" className="bf-alert bf-alert-warning" style={{ marginTop: '12px' }}>
              Badge status was confirmed, but individual token index matching failed. Check RPC connection.
            </p>
          )}

          {hasBadge &&
            !holdersLoading &&
            !holdersError &&
            badgeHolderResults &&
            tokenId === undefined && (
              <p role="alert" className="bf-alert bf-alert-info" style={{ marginTop: '12px' }}>
                The contract indicates this wallet holds a badge, but its token index has not yet synchronized.
              </p>
            )}
        </>
      )}

      {/* Protocol footnote disclaimer */}
      <p style={{
        margin: '12px 0 0',
        padding: '14px 18px',
        borderLeft: '3px solid var(--accent)',
        borderRadius: '0 var(--radius-md) var(--radius-md) 0',
        background: 'var(--bg-elevated)',
        color: 'var(--text-tertiary)',
        fontSize: '12px',
        lineHeight: 1.6,
      }}>
        Reputation credentials are read directly from the BondFlow smart contract on Anvil.
        Payment metrics are sealed at checkout time; future leases will append to your portable on-chain credit history.
      </p>
    </div>
  );
}