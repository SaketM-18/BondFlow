import { useCallback, useEffect, useState } from "react";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useWriteContract,
} from "wagmi";
import { formatEther, formatUnits } from "viem";
import bondFlowAbi from "../abi-BondFlow-temp.json";
import {
  BONDFLOW_ADDRESS,
  BONDFLOW_CHAIN_ID,
  TENANT_REPUTATION_NFT_ADDRESS,
} from "../contracts/bondFlowConfig";

const TENANT_REPUTATION_NFT_ABI = [
  {
    type: "function",
    name: "hasPrimeBadge",
    stateMutability: "view",
    inputs: [
      {
        name: "tenant",
        type: "address",
      },
    ],
    outputs: [
      {
        name: "",
        type: "bool",
      },
    ],
  },
];

const STATUS_CONFIG = {
  0: { label: "Pending Your Approval & Deposit", badgeClass: "bf-badge-pending", desc: "Review lease terms and lock deposit to activate." },
  1: { label: "Active & Protected", badgeClass: "bf-badge-active", desc: "Lease active. Monthly rent payments recorded on-chain." },
  2: { label: "Move-Out in Progress", badgeClass: "bf-badge-pending", desc: "7-day auto-refund countdown is active." },
  3: { label: "Completed & Refunded", badgeClass: "bf-badge-settled", desc: "Security deposit released back to your wallet." },
  4: { label: "Dispute Under Review", badgeClass: "bf-badge-disputed", desc: "Claim submitted with photographic evidence." },
};

function formatUSD(value) {
  return `$${Number(formatUnits(value, 8)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function shortenAddress(value) {
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function formatCountdown(deadline, now) {
  const current = now ?? Math.floor(Date.now() / 1000);
  const remaining = deadline - current;

  if (deadline <= 0) {
    return "Move-out has not been initiated.";
  }

  if (remaining <= 0) {
    return "Refund deadline reached - funds ready for automated release!";
  }

  const days = Math.floor(remaining / 86400);
  const hours = Math.floor((remaining % 86400) / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;

  return `${days}d ${hours}h ${minutes}m ${seconds}s remaining`;
}

export default function TenantLeaseDashboard() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: BONDFLOW_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();

  const [leases, setLeases] = useState([]);
  const [hasPrimeBadge, setHasPrimeBadge] = useState(false);
  const [badgeLoading, setBadgeLoading] = useState(false);
  const [badgeError, setBadgeError] = useState("");
  const [currentTime, setCurrentTime] = useState(() => Math.floor(Date.now() / 1000));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyLeaseId, setBusyLeaseId] = useState(null);
  const [toast, setToast] = useState(null);
  const [expandedLeaseId, setExpandedLeaseId] = useState(null);

  function showToast(type, message, duration = 5000) {
    setToast({ type, message });
    if (duration > 0) {
      window.setTimeout(() => setToast(null), duration);
    }
  }

  // Load Tenant Leases
  const loadLeases = useCallback(async () => {
    if (!isConnected || !address) {
      setLeases([]);
      setError("");
      setLoading(false);
      setHasPrimeBadge(false);
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setLeases([]);
      setError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    if (!publicClient) {
      setError("Blockchain client unavailable.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const nextId = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "nextLeaseId",
      });

      const count = Number(nextId);
      const results = [];

      for (let id = 1; id < count; id += 1) {
        try {
          const lease = await publicClient.readContract({
            address: BONDFLOW_ADDRESS,
            abi: bondFlowAbi,
            functionName: "getLease",
            args: [BigInt(id)],
          });

          if (lease.tenant.toLowerCase() === address.toLowerCase()) {
            results.push({
              id,
              landlord: lease.landlord,
              tenant: lease.tenant,
              status: Number(lease.status),
              tenantSigned: lease.tenantSigned,
              rentUSD: lease.rentUSD,
              depositUSD: lease.depositUSD,
              depositWeiLocked: lease.depositWeiLocked,
              nextRentDueDate: Number(lease.nextRentDueDate),
              totalRentPaymentsCount: Number(lease.totalRentPaymentsCount),
              conditionHash: lease.conditionHash,
              moveOutInitiatedAt: Number(lease.moveOutInitiatedAt),
              disputeDeadline: Number(lease.disputeDeadline),
            });
          }
        } catch (readError) {
          console.warn(`Could not read lease ${id}:`, readError);
        }
      }

      setLeases(results);
    } catch (readError) {
      console.error("Could not load leases:", readError);
      setError("Could not load leases. Check that local blockchain is active.");
    } finally {
      setLoading(false);
    }
  }, [address, chainId, isConnected, publicClient]);

  // Load Prime Tenant Badge
  const loadPrimeBadge = useCallback(async () => {
    if (!isConnected || !address || chainId !== BONDFLOW_CHAIN_ID || !publicClient) {
      setHasPrimeBadge(false);
      return;
    }

    setBadgeLoading(true);
    setBadgeError("");
    try {
      const result = await publicClient.readContract({
        address: TENANT_REPUTATION_NFT_ADDRESS,
        abi: TENANT_REPUTATION_NFT_ABI,
        functionName: "hasPrimeBadge",
        args: [address],
      });
      setHasPrimeBadge(Boolean(result));
    } catch {
      setHasPrimeBadge(false);
    } finally {
      setBadgeLoading(false);
    }
  }, [address, chainId, isConnected, publicClient]);

  useEffect(() => {
    loadLeases();
  }, [loadLeases]);

  useEffect(() => {
    loadPrimeBadge();
  }, [loadPrimeBadge]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Sign and Deposit Security Deposit
  async function handleSignAndDeposit(lease) {
    setError("");
    setNotice("");

    if (!isConnected || !address) {
      setError("Connect your wallet first.");
      return;
    }

    setBusyLeaseId(lease.id);
    try {
      const requiredWei = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "getEthAmountFromUSD",
        args: [lease.depositUSD],
      });

      setNotice("Submitting deposit to smart contract escrow...");
      showToast("pending", "Confirm the security deposit in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "signAndDeposit",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(`Submitted (${hash.slice(0, 10)}...). Waiting for confirmation...`);
      showToast("pending", `Broadcast: ${hash.slice(0, 10)}...`, 0);

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Transaction reverted.");
      }

      setNotice(`Lease #${lease.id} activated! Your deposit is locked safely and now earning 5% APY.`);
      showToast("success", `Lease #${lease.id} activated with price protection.`);
      await loadLeases();
    } catch (err) {
      console.error("Sign & Deposit error:", err);
      const msg = err.shortMessage || err.message || "Deposit transaction failed.";
      setError(msg);
      showToast("error", msg);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // Pay Monthly Rent
  async function handlePayRent(lease) {
    setError("");
    setNotice("");

    setBusyLeaseId(lease.id);
    try {
      const requiredWei = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "getEthAmountFromUSD",
        args: [lease.rentUSD],
      });

      setNotice("Submitting monthly rent payment...");
      showToast("pending", "Confirm rent payment in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "payMonthlyRent",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(`Submitted (${hash.slice(0, 10)}...). Awaiting confirmation...`);
      showToast("pending", `Broadcast: ${hash.slice(0, 10)}...`, 0);

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Payment transaction reverted.");
      }

      setNotice(`Monthly rent paid for Lease #${lease.id}! Recorded on your Renter Passport.`);
      showToast("success", `Monthly rent paid successfully.`);
      await loadLeases();
    } catch (err) {
      console.error("Rent payment failed:", err);
      const msg = err.shortMessage || err.message || "Rent payment failed.";
      setError(msg);
      showToast("error", msg);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // Initiate Move-Out
  async function handleInitiateMoveOut(leaseId) {
    setError("");
    setNotice("");

    setBusyLeaseId(leaseId);
    try {
      setNotice("Starting 7-day automated move-out refund timer...");
      showToast("pending", "Confirm move-out in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "initiateMoveOut",
        args: [BigInt(leaseId)],
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(`Move-out initiated (${hash.slice(0, 10)}...). Awaiting confirmation...`);
      showToast("pending", `Broadcast: ${hash.slice(0, 10)}...`, 0);

      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Move-out initiation failed.");
      }

      setNotice(`Move-out active for Lease #${leaseId}. 7-day refund timer is now ticking!`);
      showToast("success", `7-day auto-refund countdown started.`);
      await loadLeases();
    } catch (err) {
      console.error("Initiate move-out failed:", err);
      const msg = err.shortMessage || err.message || "Failed to initiate move-out.";
      setError(msg);
      showToast("error", msg);
    } finally {
      setBusyLeaseId(null);
    }
  }

  if (!isConnected) {
    return (
      <section className="bf-card" style={{ textAlign: "center", padding: "48px 24px" }}>
        <h3 style={{ fontSize: "20px", color: "#ffffff", margin: "0 0 8px" }}>Connect Your Renter Wallet</h3>
        <p style={{ color: "var(--text-secondary)", maxWidth: "460px", margin: "0 auto" }}>
          Connect the wallet address provided to your landlord to see your rental agreements, sign with price protections, and track your refunds.
        </p>
      </section>
    );
  }

  return (
    <section>
      {/* Toast Notification */}
      {toast && (
        <div className={`bf-toast bf-toast-${toast.type}`}>
          <span>{toast.type.toUpperCase()}</span>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="bf-toast-dismiss">Close</button>
        </div>
      )}

      {/* Renter Credit Passport Summary Banner */}
      <div className="passport-preview-card" style={{ marginBottom: "32px" }}>
        <div className="passport-badge-header">
          <span className="passport-tier-pill">
            {hasPrimeBadge ? "Prime Tier Verified" : "Silver Renter Profile"}
          </span>
          <span className="passport-verified-chip">
            Connected: {shortenAddress(address)}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "16px" }}>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "20px", color: "#ffffff" }}>
              {hasPrimeBadge ? "Prime Renter Status Active" : "Standard Renter Passport"}
            </h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              {hasPrimeBadge
                ? "You have earned verified on-chain credit. Eligible for 15% deposit reduction on future leases."
                : "Paying monthly rent on-chain records credit receipts and advances your tier."}
            </p>
          </div>

          <button
            type="button"
            className="bf-btn-outline"
            onClick={loadLeases}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh Leases"}
          </button>
        </div>
      </div>

      {/* Alerts */}
      {error && <p className="bf-alert bf-alert-error">{error}</p>}
      {notice && <p className="bf-alert bf-alert-success">{notice}</p>}

      {loading && <p className="bf-alert bf-alert-pending">Fetching your leases from smart contract...</p>}

      {!loading && !error && leases.length === 0 && (
        <div className="bf-card" style={{ textAlign: "center", padding: "40px 24px" }}>
          <h3 style={{ color: "#ffffff", fontSize: "18px", margin: "0 0 6px" }}>No Leases Found</h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "13.5px", maxWidth: "480px", margin: "0 auto" }}>
            No rental agreements were found for wallet <code>{shortenAddress(address)}</code>.
            Ensure your property owner entered this exact address when creating the lease.
          </p>
        </div>
      )}

      {/* LEASE CARDS */}
      <div className="bf-lease-list">
        {leases.map((lease) => {
          const statusInfo = STATUS_CONFIG[lease.status] || STATUS_CONFIG[0];
          const isExpanded = expandedLeaseId === lease.id;

          return (
            <article key={lease.id} className="bf-lease-card">
              {/* Card Header */}
              <div className="bf-lease-header">
                <div>
                  <h4 className="bf-lease-title">Agreement #{lease.id}</h4>
                  <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-tertiary)" }}>
                    Owner: {shortenAddress(lease.landlord)}
                  </p>
                </div>
                <span className={`bf-status-badge ${statusInfo.badgeClass}`}>
                  {statusInfo.label}
                </span>
              </div>

              {/* 7-Day Auto Refund Countdown Banner (Visible when Move-Out Active) */}
              {lease.status === 2 && lease.disputeDeadline > 0 && (
                <div className="bf-countdown">
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <h4>7-Day Auto-Refund Guarantee</h4>
                  </div>
                  <p className="bf-countdown-value">
                    {formatCountdown(lease.disputeDeadline, currentTime)}
                  </p>
                  <p className="bf-countdown-detail">
                    If the property owner does not submit a verified repair claim before the timer expires, 100% of your deposit automatically returns to your wallet.
                  </p>
                </div>
              )}

              {/* Scannable Financial Metrics Row */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", margin: "16px 0" }}>
                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Monthly Rent</div>
                  <div className="guarantee-pillar-val">{formatUSD(lease.rentUSD)}</div>
                </div>

                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Security Deposit</div>
                  <div className="guarantee-pillar-val highlight">{formatUSD(lease.depositUSD)}</div>
                </div>

                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">On-Time Payments</div>
                  <div className="guarantee-pillar-val">{lease.totalRentPaymentsCount} Recorded</div>
                </div>
              </div>

              {/* Action Bar based on Status */}
              <div className="bf-lease-actions">
                {/* Status 0: Sign and Deposit */}
                {lease.status === 0 && (
                  <button
                    type="button"
                    className="bf-btn-primary bf-btn-inline"
                    disabled={busyLeaseId !== null}
                    onClick={() => handleSignAndDeposit(lease)}
                  >
                    <span>{busyLeaseId === lease.id ? "Locking Deposit in Escrow..." : "Sign & Lock Security Deposit"}</span>
                  </button>
                )}

                {/* Status 1: Active Lease Controls */}
                {lease.status === 1 && (
                  <>
                    <button
                      type="button"
                      className="bf-btn-primary bf-btn-inline"
                      onClick={() => handlePayRent(lease)}
                      disabled={busyLeaseId !== null}
                    >
                      <span>{busyLeaseId === lease.id ? "Recording Payment..." : "Pay Monthly Rent ($" + (Number(formatUnits(lease.rentUSD, 8)).toFixed(0)) + ")"}</span>
                    </button>

                    <button
                      type="button"
                      className="bf-btn-danger bf-btn-inline"
                      onClick={() => handleInitiateMoveOut(lease.id)}
                      disabled={busyLeaseId !== null}
                    >
                      <span>Initiate Move-Out &amp; Start 7-Day Refund</span>
                    </button>
                  </>
                )}

                {/* Progressive Disclosure Toggle */}
                <button
                  type="button"
                  className="bf-btn-outline bf-btn-inline"
                  onClick={() => setExpandedLeaseId(isExpanded ? null : lease.id)}
                >
                  {isExpanded ? "Hide Protection Details" : "Show Protection & Proof"}
                </button>
              </div>

              {/* Progressive Disclosure: Collapsible Details Drawer */}
              {isExpanded && (
                <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--border-hairline)", animation: "fadeIn 0.2s ease-out" }}>
                  <h5 style={{ margin: "0 0 10px", fontSize: "14px", color: "#ffffff" }}>
                    Cryptographic Protection &amp; Escrow Details
                  </h5>

                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    <div>
                      <strong>Move-In Video Fingerprint (SHA-256):</strong>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "#38bdf8", wordBreak: "break-all", marginTop: "2px" }}>
                        {lease.conditionHash}
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "4px" }}>
                      <div>
                        <strong>Yield Status:</strong>
                        <span style={{ color: "#34d399", marginLeft: "6px" }}>+5.0% APY in BondYieldVault</span>
                      </div>
                      <div>
                        <strong>Deposit Status:</strong>
                        <span style={{ color: "#ffffff", marginLeft: "6px" }}>
                          {lease.depositWeiLocked > 0n
                            ? `${formatEther(lease.depositWeiLocked)} ETH locked in escrow`
                            : "Awaiting initial deposit"}
                        </span>
                      </div>
                    </div>

                    <div style={{ background: "rgba(255, 255, 255, 0.02)", padding: "10px 14px", borderRadius: "var(--radius-sm)", marginTop: "6px" }}>
                      <strong>Protection Guarantee:</strong> Your deposit is held by the smart contract. The property owner cannot withdraw or confiscate your deposit without either your approval or an itemized damage deduction with photo proof submitted during the 7-day move-out inspection window.
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}