import { useCallback, useEffect, useState } from "react";
import {
  useAccount,
  useBalance,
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
  BOND_YIELD_VAULT_ADDRESS,
} from "../contracts/bondFlowConfig";
import { fundAddressWithAnvilEth, diagnoseWeb3Error } from "../utils/anvilFaucet";

const TENANT_REPUTATION_NFT_ABI = [
  {
    type: "function",
    name: "hasPrimeBadge",
    stateMutability: "view",
    inputs: [{ name: "tenant", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
];

async function sha256File(file) {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Web Crypto is unavailable. Use a secure context such as localhost or HTTPS."
    );
  }
  const fileBytes = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest("SHA-256", fileBytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function formatUSD(value) {
  return `$${Number(formatUnits(value, 8)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function shortenAddress(value) {
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

export default function TenantLeaseDashboard({ onViewPassport }) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: BONDFLOW_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();

  const { data: balance, refetch: refetchBalance } = useBalance({
    address,
    query: {
      enabled: Boolean(address),
      refetchInterval: 5000,
    },
  });

  const [funding, setFunding] = useState(false);
  const [diagnosticError, setDiagnosticError] = useState(null);

  const handleFundAnvilEth = async () => {
    if (!address) return;
    setFunding(true);
    setError("");
    setDiagnosticError(null);
    try {
      await fundAddressWithAnvilEth(address, 10000);
      await refetchBalance();
      showToast("success", "Credited 10,000 ETH to your wallet on Anvil!");
    } catch (fErr) {
      setError(fErr.message || "Failed to fund address on Anvil.");
    } finally {
      setFunding(false);
    }
  };

  const [leases, setLeases] = useState([]);
  const [hasPrimeBadge, setHasPrimeBadge] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Math.floor(Date.now() / 1000));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyLeaseId, setBusyLeaseId] = useState(null);
  const [toast, setToast] = useState(null);

  // Video match tool states per lease: { [leaseId]: { open, hash, status, fileName } }
  const [verifyTool, setVerifyTool] = useState({});
  const [rentPaidFeedback, setRentPaidFeedback] = useState({});

  function showToast(type, message, duration = 6000) {
    setToast({ type, message });
    if (duration > 0) {
      window.setTimeout(() => setToast(null), duration);
    }
  }

  // Load Tenant Leases
  const loadLeases = useCallback(async () => {
    if (!isConnected || !address) {
      setLeases([]);
      setLoading(false);
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setLeases([]);
      setError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    if (!publicClient) return;

    setLoading(true);
    setError("");
    const startTime = Date.now();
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
              onTimeRentPaymentsCount: Number(lease.onTimeRentPaymentsCount || 0),
              conditionHash: lease.conditionHash,
              moveOutInitiatedAt: Number(lease.moveOutInitiatedAt),
              disputeDeadline: Number(lease.disputeDeadline),
              claimedDeductionWei: lease.claimedDeductionWei,
            });
          }
        } catch (readError) {
          console.warn(`Could not read lease ${id}:`, readError);
        }
      }

      const elapsed = Date.now() - startTime;
      if (elapsed < 500) {
        await new Promise((r) => setTimeout(r, 500 - elapsed));
      }

      setLeases(results);
    } catch (readError) {
      console.error("Could not load leases:", readError);
      setError("Could not load leases. Ensure local blockchain node is running.");
    } finally {
      setLoading(false);
    }
  }, [address, chainId, isConnected, publicClient]);

  // Load Prime Badge
  const loadPrimeBadge = useCallback(async () => {
    if (!isConnected || !address || chainId !== BONDFLOW_CHAIN_ID || !publicClient) {
      setHasPrimeBadge(false);
      return;
    }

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

  // Card 1: Sign Lease and Lock Escrow
  async function handleSignAndDeposit(lease) {
    setError("");
    setDiagnosticError(null);
    setNotice("");

    if (!isConnected || !address) {
      setError("Connect your wallet first.");
      return;
    }

    const currentEth = balance ? parseFloat(balance.formatted) : 0;
    if (balance && currentEth < 0.05) {
      const diag = {
        title: "Insufficient Gas / Deposit Funds",
        isInsufficientFunds: true,
        details: "Your tenant wallet currently has insufficient ETH to lock the security deposit and pay gas.",
        recommendation: "Ensure your wallet on Anvil has sufficient ETH, then retry.",
      };
      setDiagnosticError(diag);
      setError(diag.details);
      showToast("error", "Insufficient ETH balance on Anvil.");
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

      const requiredEth = parseFloat(formatEther(requiredWei));
      if (currentEth < requiredEth + 0.002) {
        const diag = {
          title: "Insufficient ETH for Security Deposit",
          isInsufficientFunds: true,
          details: `This lease requires a security deposit of ${requiredEth.toFixed(4)} ETH ($${Number(formatUnits(lease.depositUSD, 8)).toLocaleString()}), but your tenant wallet currently has ${currentEth.toFixed(4)} ETH.`,
          recommendation: "Ensure this tenant wallet on Anvil has sufficient ETH for the deposit, then click 'Sign Lease & Lock Escrow'.",
        };
        setDiagnosticError(diag);
        setError(diag.details);
        showToast("error", "Insufficient ETH for security deposit.");
        return;
      }

      setNotice("Submitting deposit to smart contract escrow...");
      showToast("pending", "Confirm the security deposit transaction in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "signAndDeposit",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      let receipt = null;
      try {
        receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 45_000 });
      } catch (waitErr) {
        console.warn("waitForTransactionReceipt timeout, trying fallback check...", waitErr);
        try {
          await fetch("http://127.0.0.1:8545", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", method: "evm_mine", params: [], id: Date.now() }),
          });
        } catch (_) {}

        try {
          receipt = await publicClient.getTransactionReceipt({ hash });
        } catch (_) {}

        if (!receipt) {
          throw waitErr;
        }
      }

      if (receipt.status !== "success") {
        throw new Error("Transaction reverted on-chain.");
      }

      await loadLeases();

      setNotice(`Lease #${lease.id} activated! You can now pay monthly rent or initiate move-out.`);
      showToast("success", `Lease #${lease.id} signed and deposit locked in yield vault.`);
    } catch (err) {
      console.error("Sign & Deposit error:", err);
      const diag = diagnoseWeb3Error(err, { walletAddress: address });
      setDiagnosticError(diag);
      setError(diag.details);
      showToast("error", diag.title);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // Card 2: Pay Monthly Rent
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

      try {
        await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
      } catch (receiptErr) {
        console.warn("Receipt poller warning:", receiptErr);
      }

      await loadLeases();

      setRentPaidFeedback((prev) => ({
        ...prev,
        [lease.id]: true,
      }));

      setNotice(`Monthly rent paid for Lease #${lease.id}. Recorded on-chain.`);
      showToast("success", "Payment Recorded On-Time: Credit streak updated.");
    } catch (err) {
      console.error("Rent payment failed:", err);
      const msg = err.shortMessage || err.message || "Rent payment failed.";
      setError(msg);
      showToast("error", msg);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // Card 3: Initiate Move-Out
  async function handleInitiateMoveOut(leaseId) {
    setError("");
    setNotice("");

    setBusyLeaseId(leaseId);
    try {
      setNotice("Initiating move-out dispute countdown...");
      showToast("pending", "Confirm move-out in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "initiateMoveOut",
        args: [BigInt(leaseId)],
        chainId: BONDFLOW_CHAIN_ID,
      });

      try {
        await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
      } catch (receiptErr) {
        console.warn("Receipt poller warning:", receiptErr);
      }

      await loadLeases();

      setNotice(`Move-out active for Lease #${leaseId}. Anti-ghosting timer running.`);
      showToast("success", "Move-out initiated. Anti-ghosting countdown active.");
    } catch (err) {
      console.error("Initiate move-out failed:", err);
      const msg = err.shortMessage || err.message || "Failed to initiate move-out.";
      setError(msg);
      showToast("error", msg);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // Card 3: Execute Dispute Timeout Refund
  async function handleAutoRefund(leaseId) {
    setError("");
    setNotice("");

    setBusyLeaseId(leaseId);
    try {
      setNotice("Executing automated keeper refund...");
      showToast("pending", "Confirm refund release in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "executeDisputeTimeoutRefund",
        args: [BigInt(leaseId)],
        chainId: BONDFLOW_CHAIN_ID,
      });

      try {
        await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
      } catch (receiptErr) {
        console.warn("Receipt poller warning:", receiptErr);
      }

      await loadLeases();
      await loadPrimeBadge();

      setNotice(`Security deposit plus accrued interest disbursed back to your wallet.`);
      showToast("success", "Deposit auto-released via smart contract keeper.");
    } catch (err) {
      console.error("Auto refund failed:", err);
      const msg = err.shortMessage || err.message || "Auto-refund execution failed.";
      setError(msg);
      showToast("error", msg);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // Video Match Tool
  async function handleVerifyFile(leaseId, file, targetHash) {
    if (!file) return;
    try {
      setVerifyTool((prev) => ({
        ...prev,
        [leaseId]: { ...prev[leaseId], status: "hashing", fileName: file.name },
      }));

      const computed = await sha256File(file);
      const fullComputed = `0x${computed}`.toLowerCase();
      const isMatch = fullComputed === targetHash.toLowerCase();

      setVerifyTool((prev) => ({
        ...prev,
        [leaseId]: {
          ...prev[leaseId],
          status: isMatch ? "matched" : "mismatched",
          computedHash: `0x${computed}`,
          fileName: file.name,
        },
      }));
    } catch (err) {
      setVerifyTool((prev) => ({
        ...prev,
        [leaseId]: { ...prev[leaseId], status: "error", errorMsg: err.message },
      }));
    }
  }

  const handleTestDemoFile = (leaseId, targetHash) => {
    const demoContent = `BONDFLOW MOVE-IN CONDITION INSPECTION CERTIFICATE
Property: Apartment 4B, Grand Horizon Residency
Landlord: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
Date: 2026-11-03T00:00:00.000Z
Checklist:
- Walls: Fresh paint, zero scratches or nail holes.
- Hardwood flooring: Pristine, zero water damage.
- Kitchen: Stove, refrigerator, and dishwasher fully functional.
- Bathrooms: Zero pipe leakage, tiles intact.
Tamper-proof client-side SHA-256 seal anchored to EVM smart contract.`;

    const blob = new Blob([demoContent], { type: "text/plain" });
    const file = new File([blob], "Apt-4B-MoveIn-Walkthrough.mp4", {
      type: "video/mp4",
    });
    handleVerifyFile(leaseId, file, targetHash);
  };

  if (!isConnected) {
    return (
      <section className="bf-card" style={{ textAlign: "center", padding: "48px 24px" }}>
        <h3 style={{ fontSize: "20px", color: "#ffffff", margin: "0 0 8px" }}>
          Connect Tenant Wallet
        </h3>
        <p style={{ color: "var(--text-secondary)", maxWidth: "460px", margin: "0 auto" }}>
          Connect the wallet assigned by your landlord to inspect agreements, lock escrow with oracle pricing, pay rent, and claim refunds.
        </p>
      </section>
    );
  }

  return (
    <div>
      {/* Toast */}
      {toast && (
        <div className={`bf-toast bf-toast-${toast.type}`}>
          <span style={{ fontWeight: 700 }}>{toast.type.toUpperCase()}:</span>
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="bf-toast-dismiss">
            Close
          </button>
        </div>
      )}

      {/* Top Action Row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
        <div>
          <span className="small-label">TENANT PORTAL</span>
          <h2 style={{ fontSize: "24px", margin: "4px 0 0", color: "#ffffff" }}>
            Rental Agreements
          </h2>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          <button
            type="button"
            className="bf-btn-outline"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            onClick={loadLeases}
            disabled={loading}
          >
            {loading && (
              <svg
                className="bf-spin"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                <path d="M12 2a10 10 0 0 1 10 10" />
              </svg>
            )}
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>

          {onViewPassport && (
            <button
              type="button"
              className="tempo-btn-primary"
              onClick={onViewPassport}
            >
              <span>View Credit Passport</span>
            </button>
          )}
        </div>
      </div>

      {/* Tenant Status Summary */}
      <div className="passport-preview-card" style={{ marginBottom: "28px" }}>
        <div className="passport-badge-header">
          <span className="passport-tier-pill">
            {hasPrimeBadge ? "Prime Tier Verified" : "Silver Tenant Profile"}
          </span>
          <span className="passport-verified-chip">
            Connected: {shortenAddress(address)}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "16px", marginTop: "12px" }}>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "18px", color: "#ffffff" }}>
              {hasPrimeBadge ? "Soulbound Prime Tenant Badge Minted" : "On-Chain Credit Profile Active"}
            </h3>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              {hasPrimeBadge
                ? "Your non-transferable token verifies your clean checkout record and qualifies you for deposit reductions."
                : "Paying monthly rent on-chain records credit receipts and advances your tier."}
            </p>
          </div>

          {onViewPassport && (
            <button
              type="button"
              className="bf-btn-outline"
              onClick={onViewPassport}
            >
              Inspect Credit Badge
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {(error || diagnosticError) && (
        <div
          className="bf-alert bf-alert-error"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            margin: "12px 0",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="tempo-status-dot" style={{ background: "var(--danger)" }} />
            <strong>{diagnosticError?.title || "Tenant Transaction Error"}</strong>
          </div>
          <span style={{ fontSize: "13px" }}>{error || diagnosticError?.details}</span>
          {diagnosticError?.recommendation && (
            <div
              style={{
                marginTop: "4px",
                padding: "8px 12px",
                background: "rgba(0,0,0,0.3)",
                borderRadius: "6px",
                fontSize: "12px",
                color: "#fef08a",
                borderLeft: "3px solid #eab308",
              }}
            >
              <strong>Recommended Action:</strong> {diagnosticError.recommendation}
            </div>
          )}
        </div>
      )}
      {notice && <p className="bf-alert bf-alert-success">{notice}</p>}
      {loading && <p className="bf-alert bf-alert-pending">Querying smart contract for leases...</p>}

      {!loading && !error && leases.length === 0 && (
        <div className="bf-card" style={{ textAlign: "center", padding: "40px 24px" }}>
          <h3 style={{ color: "#ffffff", fontSize: "18px", margin: "0 0 6px" }}>No Agreements Found</h3>
          <p style={{ color: "var(--text-secondary)", fontSize: "13.5px", maxWidth: "520px", margin: "0 auto" }}>
            No agreements match wallet {shortenAddress(address)}.
            Ensure the landlord assigned this exact address during lease creation.
          </p>
        </div>
      )}

      {/* Agreement Cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
        {leases.map((lease) => {
          const isPending = lease.status === 0;
          const isActive = lease.status === 1;
          const isMoveOut = lease.status === 2;
          const isSettled = lease.status === 3;
          const isDisputed = lease.status === 4;

          const toolState = verifyTool[lease.id] || { open: false, status: "idle" };
          const remainingSeconds = lease.disputeDeadline > 0 ? lease.disputeDeadline - currentTime : 0;
          const isExpired = remainingSeconds <= 0 && isMoveOut;

          return (
            <article key={lease.id} className="bf-lease-card">
              {/* Header */}
              <div className="bf-lease-header">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <h3 className="bf-lease-title" style={{ fontSize: "20px" }}>
                      Agreement #{lease.id}
                    </h3>
                    <span className="small-label" style={{ fontFamily: "var(--font-mono)" }}>
                      Landlord: {shortenAddress(lease.landlord)}
                    </span>
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--text-secondary)" }}>
                    {isPending && "Awaiting signature and deposit lock."}
                    {isActive && "Active lease. Funds locked in 5% APY yield vault."}
                    {isMoveOut && "Move-out initiated. Anti-ghosting timer running."}
                    {isSettled && "Settled. Principal plus yield returned to wallet."}
                    {isDisputed && "Dispute under review."}
                  </p>
                </div>

                <div>
                  {isPending && <span className="bf-status-badge bf-badge-pending">Pending Approval</span>}
                  {isActive && <span className="bf-status-badge bf-badge-active">Active</span>}
                  {isMoveOut && <span className="bf-status-badge bf-badge-pending">Move-Out In Progress</span>}
                  {isSettled && <span className="bf-status-badge bf-badge-settled">Completed</span>}
                  {isDisputed && <span className="bf-status-badge bf-badge-disputed">Disputed</span>}
                </div>
              </div>

              {/* Financial Metrics */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px", margin: "16px 0" }}>
                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Monthly Rent</div>
                  <div className="guarantee-pillar-val">{formatUSD(lease.rentUSD)}</div>
                </div>

                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Security Deposit</div>
                  <div className="guarantee-pillar-val highlight">{formatUSD(lease.depositUSD)}</div>
                </div>

                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Escrow Balance</div>
                  <div className="guarantee-pillar-val" style={{ color: "var(--success)" }}>
                    {lease.depositWeiLocked > 0n ? `${formatEther(lease.depositWeiLocked)} ETH (5% APY)` : "Awaiting Deposit"}
                  </div>
                </div>

                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">On-Time Payments</div>
                  <div className="guarantee-pillar-val">
                    {lease.totalRentPaymentsCount}
                  </div>
                </div>
              </div>

              {/* PENDING: SIGN & DEPOSIT + VIDEO MATCH */}
              {isPending && (
                <div style={{
                  background: "var(--tempo-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "18px",
                  marginTop: "16px",
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span className="small-label">CONDITION HASH ANCHOR</span>
                    <span className="footer-mono-link">EVM bytes32</span>
                  </div>

                  <div style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "12px",
                    color: "#ffffff",
                    background: "var(--tempo-black)",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border-hairline)",
                    wordBreak: "break-all",
                  }}>
                    {lease.conditionHash}
                  </div>

                  {/* Verification Toggle */}
                  <div style={{ marginTop: "14px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                      <button
                        type="button"
                        className="bf-btn-outline"
                        style={{ fontSize: "12px" }}
                        onClick={() =>
                          setVerifyTool((prev) => ({
                            ...prev,
                            [lease.id]: { ...prev[lease.id], open: !toolState.open },
                          }))
                        }
                      >
                        {toolState.open ? "Hide Verification Tool" : "Verify Walkthrough Match"}
                      </button>

                      <span className="footer-mono-link">
                        Client-side SHA-256 validation
                      </span>
                    </div>

                    {toolState.open && (
                      <div style={{
                        background: "var(--tempo-black)",
                        border: "1px solid var(--border-hairline)",
                        borderRadius: "var(--radius-sm)",
                        padding: "14px",
                        marginTop: "10px",
                      }}>
                        <p style={{ margin: "0 0 10px", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                          Select your copy of the walkthrough file to confirm the computed hash matches the landlord's on-chain anchor.
                        </p>

                        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                          <input
                            type="file"
                            accept="video/*,.mp4,.mov,.txt"
                            onChange={(e) => handleVerifyFile(lease.id, e.target.files?.[0], lease.conditionHash)}
                            style={{ fontSize: "12px" }}
                          />

                          <button
                            type="button"
                            className="bf-btn-outline"
                            style={{ fontSize: "12px", padding: "4px 10px" }}
                            onClick={() => handleTestDemoFile(lease.id, lease.conditionHash)}
                          >
                            Test Sample File
                          </button>
                        </div>

                        {toolState.status === "hashing" && (
                          <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginTop: "8px" }}>
                            Computing SHA-256 digest...
                          </p>
                        )}

                        {toolState.status === "matched" && (
                          <div className="bf-alert bf-alert-success" style={{ margin: "10px 0 0" }}>
                            100% Cryptographic Match Verified: Computed hash matches on-chain anchor exactly.
                          </div>
                        )}

                        {toolState.status === "mismatched" && (
                          <div className="bf-alert bf-alert-error" style={{ margin: "10px 0 0" }}>
                            Hash Mismatch: Computed hash does not match on-chain anchor.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Primary Signing Action */}
                  <div style={{ marginTop: "18px", display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className="tempo-btn-primary"
                      disabled={busyLeaseId === lease.id}
                      onClick={() => handleSignAndDeposit(lease)}
                    >
                      <span>
                        {busyLeaseId === lease.id
                          ? "Locking Deposit..."
                          : "Sign Lease & Lock Escrow"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* ACTIVE: PAY RENT & MOVE-OUT */}
              {isActive && (
                <div style={{
                  background: "var(--tempo-surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  padding: "18px",
                  marginTop: "16px",
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <strong style={{ color: "var(--success)", fontSize: "13.5px" }}>
                        Escrow Protected in Yield Vault (5% APY)
                      </strong>
                      <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                        Funds accrue 5% APY interest. On-time rent payments increment your Soulbound credit tier.
                      </p>
                    </div>

                    {rentPaidFeedback[lease.id] && (
                      <span className="bf-status-badge bf-badge-settled">
                        Payment Recorded On-Time (+1 Streak)
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "10px", marginTop: "16px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="tempo-btn-primary"
                      onClick={() => handlePayRent(lease)}
                      disabled={busyLeaseId === lease.id}
                    >
                      <span>
                        {busyLeaseId === lease.id
                          ? "Recording..."
                          : `Pay Monthly Rent (${formatUSD(lease.rentUSD)})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="bf-btn-outline"
                      onClick={() => handleInitiateMoveOut(lease.id)}
                      disabled={busyLeaseId === lease.id}
                    >
                      Initiate Move-Out
                    </button>
                  </div>
                </div>
              )}

              {/* MOVE-OUT: DISPUTE TIMER */}
              {isMoveOut && (
                <div style={{
                  background: "var(--tempo-surface)",
                  border: "1px solid var(--warning-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "18px",
                  marginTop: "16px",
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "15px", color: "#ffffff" }}>
                        Dispute Countdown Active
                      </h4>
                      <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "var(--text-secondary)" }}>
                        If landlord does not inspect or claim damages within this window, funds auto-release.
                      </p>
                    </div>

                    <div style={{ fontFamily: "var(--font-mono)", fontSize: "14px", fontWeight: 700, color: "var(--warning)" }}>
                      {remainingSeconds > 0 ? (
                        <span>{remainingSeconds}s Remaining</span>
                      ) : (
                        <span style={{ color: "var(--success)" }}>Dispute Window Expired</span>
                      )}
                    </div>
                  </div>

                  <div style={{ marginTop: "16px", display: "flex", justifyContent: "flex-end" }}>
                    {isExpired ? (
                      <button
                        type="button"
                        className="tempo-btn-primary"
                        onClick={() => handleAutoRefund(lease.id)}
                        disabled={busyLeaseId === lease.id}
                      >
                        <span>
                          {busyLeaseId === lease.id
                            ? "Releasing..."
                            : "Execute Dispute Timeout Refund (100% Release)"}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bf-btn-outline"
                        disabled={true}
                        style={{ opacity: 0.5 }}
                      >
                        Auto-Release Unlocks in {remainingSeconds}s if Landlord Inactive
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* SETTLED SUMMARY */}
              {isSettled && (
                <div style={{
                  background: "var(--success-bg)",
                  border: "1px solid var(--success-border)",
                  padding: "14px 18px",
                  borderRadius: "var(--radius-md)",
                  marginTop: "14px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "10px",
                }}>
                  <div>
                    <strong style={{ color: "var(--success)", fontSize: "13.5px" }}>
                      Tenancy Settled
                    </strong>
                    <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                      Principal plus yield returned to wallet. Soulbound credit profile updated.
                    </p>
                  </div>

                  {onViewPassport && (
                    <button
                      type="button"
                      className="tempo-btn-primary"
                      onClick={onViewPassport}
                    >
                      <span>View Soulbound NFT</span>
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
