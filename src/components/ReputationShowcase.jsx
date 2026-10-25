import { useMemo } from 'react';
import {
  useAccount,
  useChainId,
  useReadContract,
  useReadContracts,
} from 'wagmi';

import { anvil } from '../web3Config';
import { tenantReputationAbi } from '../tenantReputationAbi';

const NFT_ADDRESS = '0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0';

/* Reusable card for reputation statistics */
function StatCard({ label, value, description }) {
  return (
    <article className="portal-card reputation-stat-card">
      <span className="small-label">{label}</span>

      <h3>{value}</h3>

      <p>{description}</p>
    </article>
  );
}

export default function ReputationShowcase() {
  const { address, isConnected } = useAccount();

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
   * Check whether the connected wallet has a Prime Tenant badge.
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
   *
   * Token IDs begin at 1 in TenantReputationNFT.sol.
   * badgeHolders(tokenId) tells us which wallet owns each badge.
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
   *
   * We do not assume that the most recently minted NFT
   * belongs to the connected tenant.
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
    error: leaseError,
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
    error: paymentsError,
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
   * Format the connected wallet address for display.
   */
  const shortAddress = address
    ? `${address.slice(0, 8)}...${address.slice(-6)}`
    : 'Not connected';

  /*
   * Display a clear network error instead of misleading data.
   */
  if (isConnected && !correctNetwork) {
    return (
      <div className="reputation-showcase">
        <section className="portal-card reputation-message">
          <div className="reputation-icon">⛓️</div>

          <h3>Switch to Anvil Local</h3>

          <p>
            The reputation showcase uses your local Anvil blockchain.
            Switch your connected wallet to Anvil Local, with chain ID 31337.
          </p>

          <p>Current chain ID: {chainId}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="reputation-showcase">
      {/* NFT collection information */}
      <section className="reputation-panel">
        <div className="reputation-icon">🏆</div>

        <span className="small-label">
          ON-CHAIN TENANT CREDENTIAL
        </span>

        <h3>
          {nameLoading
            ? 'Loading collection...'
            : collectionName || 'BondFlow Prime Tenant'}
        </h3>

        <p>
          A soulbound NFT designed to recognize tenants through the
          BondFlow rental process.
        </p>

        <div className="reputation-collection-tag">
          Collection symbol:{' '}
          {collectionSymbol || (symbolError ? 'Unavailable' : 'BFPT')}
        </div>

        {nameError && (
          <p role="alert">
            Unable to retrieve the NFT collection name.
          </p>
        )}
      </section>

      {/* Wallet connection status */}
      {!isConnected ? (
        <section className="portal-card reputation-message">
          <h3>Connect your wallet</h3>

          <p>
            Connect your wallet using the button at the top of the page
            to check your Prime Tenant reputation.
          </p>
        </section>
      ) : (
        <>
          <section className="portal-card reputation-wallet-card">
            <span className="small-label">
              CONNECTED WALLET
            </span>

            <h3>{shortAddress}</h3>

            <p>
              Your reputation is checked against this wallet address.
            </p>
          </section>

          {/* Prime Tenant badge status */}
          {badgeLoading ? (
            <section className="portal-card reputation-message">
              <h3>Checking your reputation...</h3>

              <p>
                Reading your badge status from the blockchain.
              </p>
            </section>
          ) : badgeError ? (
            <section
              className="portal-card reputation-message"
              role="alert"
            >
              <h3>Unable to read reputation</h3>

              <p>
                {badgeError.shortMessage ||
                  badgeError.message ||
                  'Check that Anvil is running and the NFT contract is deployed.'}
              </p>
            </section>
          ) : hasBadge ? (
            <section className="reputation-panel reputation-earned">
              <div className="reputation-icon">🏆</div>

              <span className="small-label">
                CREDENTIAL VERIFIED ON-CHAIN
              </span>

              <h2>Prime Tenant Badge Earned!</h2>

              <p>
                This wallet has a BondFlow Prime Tenant badge recorded
                on the blockchain.
              </p>

              <div className="reputation-badge-status">
                ✓ Badge verified
              </div>
            </section>
          ) : (
            <section className="portal-card reputation-message">
              <h3>No Prime Tenant badge yet</h3>

              <p>
                This wallet has not been recorded as a Prime Tenant.
                The badge can be issued through BondFlow's eligible
                completed-refund process.
              </p>
            </section>
          )}

          {/* Reputation statistics */}
          <div className="portal-grid reputation-stats-grid">
            <StatCard
              label="TOTAL BADGES MINTED"
              value={
                totalLoading
                  ? 'Loading...'
                  : totalError
                    ? 'Unavailable'
                    : String(totalMinted ?? 0n)
              }
              description="Total reputation NFTs issued by the collection."
            />

            <StatCard
              label="BADGES OWNED"
              value={
                balanceLoading
                  ? 'Loading...'
                  : balanceError
                    ? 'Unavailable'
                    : String(badgeBalance ?? 0n)
              }
              description="NFTs currently held by this wallet."
            />

            <StatCard
              label="YOUR BADGE TOKEN ID"
              value={
                !hasBadge
                  ? '—'
                  : tokenId !== undefined
                    ? String(tokenId)
                    : holdersLoading
                      ? 'Loading...'
                      : holdersError
                        ? 'Unavailable'
                        : 'Not found'
              }
              description="The actual minted NFT identified for this wallet."
            />

            <StatCard
              label="ASSOCIATED LEASE"
              value={
                !hasBadge
                  ? '—'
                  : leaseError
                    ? 'Unavailable'
                    : leaseId !== undefined
                      ? String(leaseId)
                      : leaseLoading || tokenId !== undefined
                        ? 'Loading...'
                        : holdersLoading
                          ? 'Loading...'
                          : 'Not found'
              }
              description="Lease ID recorded for your badge."
            />

            <StatCard
              label="ON-TIME PAYMENTS AT MINT"
              value={
                !hasBadge
                  ? '—'
                  : paymentsError
                    ? 'Unavailable'
                    : onTimePayments !== undefined
                      ? String(onTimePayments)
                      : paymentsLoading || tokenId !== undefined
                        ? 'Loading...'
                        : holdersLoading
                          ? 'Loading...'
                          : 'Not found'
              }
              description="On-time payment count recorded when your badge was minted."
            />
          </div>

          {/* Token lookup errors */}
          {hasBadge && holdersError && (
            <section
              className="portal-card reputation-message"
              role="alert"
            >
              <h3>Unable to locate your badge details</h3>

              <p>
                Your badge status was read successfully, but the token
                ownership lookup failed. Check your Anvil connection.
              </p>
            </section>
          )}

          {hasBadge &&
            !holdersLoading &&
            !holdersError &&
            badgeHolderResults &&
            tokenId === undefined && (
              <section className="portal-card reputation-message">
                <h3>Badge details could not be matched</h3>

                <p>
                  The contract reports that this wallet has a Prime
                  Tenant badge, but its token ID could not be found
                  among the minted token records.
                </p>
              </section>
            )}
        </>
      )}

      {/* Data accuracy note */}
      <p className="reputation-disclaimer">
        Reputation details are read from the local blockchain.
        The on-time payment count reflects the value recorded when
        the badge was minted; it may not include later payments.
      </p>
    </div>
  );
}