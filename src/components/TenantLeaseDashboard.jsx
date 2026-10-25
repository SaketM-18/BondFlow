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

const STATUS_NAMES = [
  "Awaiting tenant signature",
  "Active",
  "Move-out pending",
  "Settled",
  "Disputed",
];

function formatUSD(value) {
  return `$${Number(formatUnits(value, 8)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function shortenAddress(value) {
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function formatCountdown(deadline) {
  const now = Math.floor(Date.now() / 1000);
  const remaining = deadline - now;

  if (deadline <= 0) {
    return "Move-out has not been initiated.";
  }

  if (remaining <= 0) {
    return "Deadline reached — automatic refund may be available.";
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

  const publicClient = usePublicClient({
    chainId: BONDFLOW_CHAIN_ID,
  });

  const { writeContractAsync } = useWriteContract();

  const [leases, setLeases] = useState([]);

  // Prime Tenant Badge states
  const [hasPrimeBadge, setHasPrimeBadge] = useState(false);
  const [badgeLoading, setBadgeLoading] = useState(false);
  const [badgeError, setBadgeError] = useState("");

  const [currentTime, setCurrentTime] = useState(
    Math.floor(Date.now() / 1000)
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyLeaseId, setBusyLeaseId] = useState(null);
  const [toast, setToast] = useState(null);

  function showToast(type, message, duration = 5000) {
    setToast({ type, message });

    if (duration > 0) {
      window.setTimeout(() => setToast(null), duration);
    }
  }

  // --------------------------------------------------
  // LOAD TENANT LEASES
  // --------------------------------------------------

  const loadLeases = useCallback(async () => {
    if (!isConnected || !address) {
  setLeases([]);
  setError("");
  setLoading(false);
  setHasPrimeBadge(false);
  setBadgeError("");
  setBadgeLoading(false);
  return;
}

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setLeases([]);
      setError("Switch MetaMask to Anvil Local (Chain ID 31337).");
      return;
    }

    if (!publicClient) {
      setError("Blockchain client is unavailable.");
      return;
    }

    setLoading(true);
    setError("");
    setLeases([]);

    try {
      const nextId = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "nextLeaseId",
      });

      const count = Number(nextId);
      const results = [];

      for (let id = 0; id < count; id += 1) {
        try {
          const lease = await publicClient.readContract({
            address: BONDFLOW_ADDRESS,
            abi: bondFlowAbi,
            functionName: "getLease",
            args: [BigInt(id)],
          });

          if (
            lease.tenant.toLowerCase() === address.toLowerCase()
          ) {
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
              totalRentPaymentsCount: Number(
                lease.totalRentPaymentsCount
              ),
              conditionHash: lease.conditionHash,
              moveOutInitiatedAt: Number(
                lease.moveOutInitiatedAt
              ),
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

      setError(
        "Could not read leases. Check Anvil is running and the contract address and ABI are correct."
      );
    } finally {
      setLoading(false);
    }
  }, [address, chainId, isConnected, publicClient]);

  // --------------------------------------------------
  // LOAD PRIME TENANT BADGE
  // --------------------------------------------------

  const loadPrimeBadge = useCallback(async () => {
    if (!isConnected || !address) {
      setHasPrimeBadge(false);
      setBadgeError("");
      
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setHasPrimeBadge(false);
      setBadgeError(
        "Switch to Anvil Local (Chain ID 31337) to check your badge."
      );
      return;
    }

    if (!publicClient) {
      setBadgeError("Blockchain client is unavailable.");
      return;
    }

    setBadgeLoading(true);
    setBadgeError("");
    setHasPrimeBadge(false);

    try {
      const result = await publicClient.readContract({
        address: TENANT_REPUTATION_NFT_ADDRESS,
        abi: TENANT_REPUTATION_NFT_ABI,
        functionName: "hasPrimeBadge",
        args: [address],
      });

      setHasPrimeBadge(Boolean(result));
    } catch (readError) {
      console.error(
        "Could not load Prime Tenant badge:",
        readError
      );

      setHasPrimeBadge(false);

      setBadgeError(
        "Could not verify your badge. Check that Anvil is running and the NFT address is correct."
      );
    } finally {
      setBadgeLoading(false);
    }
  }, [address, chainId, isConnected, publicClient]);

  // Load leases when the wallet or network changes.
  useEffect(() => {
    loadLeases();
  }, [loadLeases]);

  // Automatically check the connected wallet's badge.
  useEffect(() => {
    loadPrimeBadge();
  }, [loadPrimeBadge]);

  // Update the countdown every second.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Math.floor(Date.now() / 1000));
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // --------------------------------------------------
  // SIGN LEASE AND DEPOSIT SECURITY DEPOSIT
  // --------------------------------------------------

  async function handleSignAndDeposit(lease) {
    setError("");
    setNotice("");

    if (!isConnected || !address) {
      setError("Connect the tenant wallet first.");
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setError("Switch MetaMask to Anvil Local (Chain ID 31337).");
      return;
    }

    if (
      lease.tenant.toLowerCase() !== address.toLowerCase()
    ) {
      setError(
        "The connected wallet is not the tenant for this lease."
      );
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

      setNotice("Submitting deposit transaction…");

      showToast(
        "pending",
        "Confirm the security deposit in your wallet.",
        0
      );

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "signAndDeposit",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(
        `Transaction sent (${hash.slice(0, 10)}…). Waiting for confirmation…`
      );

      showToast(
        "pending",
        `Deposit transaction broadcast: ${hash.slice(0, 10)}…`,
        0
      );

      const receipt =
        await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status !== "success") {
        throw new Error("The deposit transaction reverted.");
      }

      setNotice(
        `Lease #${lease.id} activated successfully! Transaction: ${hash}`
      );

      showToast(
        "success",
        `Lease #${lease.id} activated successfully.`
      );

      await loadLeases();
    } catch (transactionError) {
      console.error(
        "Sign & Deposit failed:",
        transactionError
      );

      const message =
        transactionError.shortMessage ||
        transactionError.message ||
        "Sign & Deposit failed.";

      setError(message);
      showToast("error", message);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // --------------------------------------------------
  // PAY MONTHLY RENT
  // --------------------------------------------------

  async function handlePayRent(lease) {
    setError("");
    setNotice("");

    if (!isConnected || !address) {
      setError("Connect the tenant wallet first.");
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setError("Switch MetaMask to Anvil Local (Chain ID 31337).");
      return;
    }

    if (
      lease.tenant.toLowerCase() !== address.toLowerCase()
    ) {
      setError(
        "The connected wallet is not the tenant for this lease."
      );
      return;
    }

    if (lease.status !== 1) {
      setError("Rent can only be paid for an active lease.");
      return;
    }

    setBusyLeaseId(lease.id);

    try {
      const requiredWei = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "getEthAmountFromUSD",
        args: [lease.rentUSD],
      });

      setNotice("Submitting monthly rent payment...");

      showToast(
        "pending",
        "Confirm the monthly rent payment in your wallet.",
        0
      );

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "payMonthlyRent",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(
        `Transaction submitted (${hash.slice(0, 10)}…). Waiting for confirmation...`
      );

      showToast(
        "pending",
        `Rent transaction broadcast: ${hash.slice(0, 10)}…`,
        0
      );

      const receipt =
        await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status !== "success") {
        throw new Error("The rent payment transaction failed.");
      }

      setNotice(
        `Monthly rent paid successfully for Lease #${lease.id}!`
      );

      showToast(
        "success",
        `Monthly rent paid for Lease #${lease.id}.`
      );

      await loadLeases();
    } catch (transactionError) {
      console.error("Rent payment failed:", transactionError);

      const message =
        transactionError.shortMessage ||
        transactionError.message ||
        "Monthly rent payment failed.";

      setError(message);
      showToast("error", message);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // --------------------------------------------------
  // INITIATE MOVE-OUT
  // --------------------------------------------------

  async function handleInitiateMoveOut(leaseId) {
    setError("");
    setNotice("");

    if (!isConnected || !address) {
      setError("Connect the tenant wallet first.");
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setError("Switch MetaMask to Anvil Local (Chain ID 31337).");
      return;
    }

    const lease = leases.find(
      (item) => String(item.id) === String(leaseId)
    );

    if (!lease) {
      const message = `Lease #${leaseId} could not be found.`;

      setError(message);
      showToast("error", message);
      return;
    }

    if (
      lease.tenant.toLowerCase() !== address.toLowerCase()
    ) {
      setError(
        "Only the tenant assigned to this lease can initiate move-out."
      );
      return;
    }

    if (lease.status !== 1) {
      setError(
        "Move-out can only be initiated for an active lease."
      );
      return;
    }

    if (!publicClient) {
      setError("Blockchain client is unavailable.");
      return;
    }

    setBusyLeaseId(lease.id);

    try {
      setNotice("Submitting move-out request...");

      showToast(
        "pending",
        "Confirm the move-out transaction in your wallet.",
        0
      );

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "initiateMoveOut",
        args: [BigInt(lease.id)],
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(
        `Move-out transaction submitted (${hash.slice(0, 10)}…). Waiting for confirmation...`
      );

      showToast(
        "pending",
        `Move-out transaction broadcast: ${hash.slice(0, 10)}…`,
        0
      );

      const receipt =
        await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status !== "success") {
        throw new Error("The move-out transaction failed.");
      }

      setNotice(
        `Move-out initiated successfully for Lease #${lease.id}.`
      );

      showToast(
        "success",
        `Move-out initiated for Lease #${lease.id}. The refund deadline is now set by the contract.`
      );

      await loadLeases();
    } catch (transactionError) {
      console.error(
        "Initiate move-out failed:",
        transactionError
      );

      const message =
        transactionError.shortMessage ||
        transactionError.message ||
        "Unable to initiate move-out.";

      setError(message);
      showToast("error", message);
    } finally {
      setBusyLeaseId(null);
    }
  }

  // --------------------------------------------------
  // WALLET NOT CONNECTED
  // --------------------------------------------------

  if (!isConnected) {
    return (
      <section className="portal-card">
        <h3>Tenant Leases</h3>
        <p>
          Connect the tenant wallet to view leases assigned to it.
        </p>
      </section>
    );
  }

  // --------------------------------------------------
  // TENANT DASHBOARD UI
  // --------------------------------------------------

  return (
    <section className="portal-card tenant-leases">
      {/* Transaction notification */}
      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          aria-live="polite"
          style={{
            position: "fixed",
            top: "24px",
            right: "24px",
            zIndex: 9999,
            maxWidth: "min(420px, calc(100vw - 32px))",
            padding: "14px 18px",
            borderRadius: "12px",
            color: "#fff",
            background:
              toast.type === "success"
                ? "#166534"
                : toast.type === "error"
                  ? "#991b1b"
                  : "#1e3a8a",
            boxShadow: "0 10px 30px rgba(0,0,0,0.22)",
            fontSize: "14px",
            lineHeight: 1.5,
            overflowWrap: "anywhere",
          }}
        >
          <strong
            style={{
              display: "block",
              marginBottom: "3px",
            }}
          >
            {toast.type === "success"
              ? "Transaction confirmed"
              : toast.type === "error"
                ? "Transaction failed"
                : "Transaction in progress"}
          </strong>

          {toast.message}

          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            style={{
              marginLeft: "12px",
              color: "inherit",
              background: "transparent",
              border: 0,
              cursor: "pointer",
              fontSize: "18px",
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Dashboard heading */}
      <div className="section-heading">
        <div>
          <span className="small-label">
            ON-CHAIN RENTAL AGREEMENTS
          </span>
          <h3>My Rental Leases</h3>
        </div>

        <button
          type="button"
          className="portal-button"
          onClick={loadLeases}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <p>
        Connected tenant:{" "}
        <strong>{shortenAddress(address)}</strong>
      </p>

      {/* --------------------------------------------------
          PRIME TENANT BADGE DISPLAY
      -------------------------------------------------- */}

      <div
        style={{
          margin: "16px 0",
          padding: "18px",
          border: hasPrimeBadge
            ? "1px solid #86efac"
            : "1px solid #d1d5db",
          borderRadius: "14px",
          background: hasPrimeBadge ? "#f0fdf4" : "#f9fafb",
          color: "#111827",
        }}
      >
        {badgeLoading ? (
          <p role="status" style={{ margin: 0 }}>
            Checking your on-chain reputation badge…
          </p>
        ) : badgeError ? (
          <div>
            <p role="alert">{badgeError}</p>

            <button
              type="button"
              className="portal-button"
              onClick={loadPrimeBadge}
            >
              Retry badge check
            </button>
          </div>
        ) : hasPrimeBadge ? (
          <div>
            <h4
              style={{
                margin: "0 0 8px",
                color: "#166534",
                fontSize: "18px",
              }}
            >
              🏆 Prime Tenant Badge
            </h4>

            <p style={{ margin: "0 0 8px" }}>
              Your wallet has a Prime Tenant reputation badge
              verified on-chain.
            </p>

            <p style={{ margin: "0 0 8px" }}>
              <strong>Token type:</strong> Soulbound NFT
            </p>

            <p style={{ margin: "0 0 12px" }}>
              <strong>Transferability:</strong> Non-transferable
            </p>

            <button
              type="button"
              className="portal-button"
              onClick={loadPrimeBadge}
            >
              Refresh badge
            </button>
          </div>
        ) : (
          <div>
            <h4
              style={{
                margin: "0 0 8px",
                fontSize: "18px",
              }}
            >
              🏅 Prime Tenant Reputation
            </h4>

            <p style={{ margin: "0 0 12px" }}>
              No Prime Tenant badge has been recorded for this
              wallet yet.
            </p>

            <button
              type="button"
              className="portal-button"
              onClick={loadPrimeBadge}
            >
              Check again
            </button>
          </div>
        )}
      </div>

      {/* Network warning */}
      {chainId !== BONDFLOW_CHAIN_ID && (
        <p role="alert">
          Switch MetaMask to Anvil Local (Chain ID 31337).
        </p>
      )}

      {/* Errors and transaction notices */}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      {loading && <p>Loading leases from the blockchain…</p>}

      {!loading && !error && leases.length === 0 && (
        <p>
          No leases were found for this wallet. Make sure this is
          the exact tenant address entered when the landlord
          created the lease.
        </p>
      )}

      {/* --------------------------------------------------
          LEASE CARDS
      -------------------------------------------------- */}

      {leases.map((lease) => (
        <article className="portal-card" key={lease.id}>
          <h4>Lease #{lease.id}</h4>

          {/* Move-out refund countdown */}
          {lease.status === 2 && lease.disputeDeadline > 0 && (
            <div
              style={{
                margin: "16px 0",
                padding: "16px",
                border: "1px solid #f59e0b",
                borderRadius: "12px",
                background: "#fffbeb",
                color: "#92400e",
              }}
            >
              <h4 style={{ margin: "0 0 8px" }}>
                ⏳ Move-Out Refund Countdown
              </h4>

              <p style={{ margin: 0, fontWeight: 700 }}>
                {formatCountdown(lease.disputeDeadline)}
              </p>

              <p
                style={{
                  margin: "8px 0 0",
                  fontSize: "13px",
                }}
              >
                The dispute deadline is{" "}
                {new Date(
                  lease.disputeDeadline * 1000
                ).toLocaleString()}
                .
              </p>
            </div>
          )}

          <p>
            <strong>Status:</strong>{" "}
            {STATUS_NAMES[lease.status] ?? "Unknown"}
          </p>

          <p>
            <strong>Landlord:</strong>{" "}
            {shortenAddress(lease.landlord)}
          </p>

          <p>
            <strong>Monthly rent:</strong>{" "}
            {formatUSD(lease.rentUSD)}
          </p>

          <p>
            <strong>Security deposit:</strong>{" "}
            {formatUSD(lease.depositUSD)}
          </p>

          {lease.depositWeiLocked > 0n && (
            <p>
              <strong>ETH deposited:</strong>{" "}
              {formatEther(lease.depositWeiLocked)} ETH
            </p>
          )}

          {/* Sign lease and deposit */}
          {lease.status === 0 && (
            <button
              type="button"
              className="primary-button"
              disabled={busyLeaseId !== null}
              onClick={() => handleSignAndDeposit(lease)}
            >
              {busyLeaseId === lease.id
                ? "Signing & Depositing…"
                : "Sign & Deposit"}
            </button>
          )}

          {/* Active lease actions */}
          {lease.status === 1 && (
            <div>
              <p>
                Rent payments recorded:{" "}
                {lease.totalRentPaymentsCount}
              </p>

              {/* Pay rent button */}
              <button
                type="button"
                className="pay-rent-button"
                onClick={() => handlePayRent(lease)}
                disabled={
                  busyLeaseId !== null || loading
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                  width: "100%",
                  maxWidth: "280px",
                  marginTop: "10px",
                  padding: "13px 20px",
                  border: "1px solid #1d4ed8",
                  borderRadius: "10px",
                  background:
                    busyLeaseId === lease.id
                      ? "#64748b"
                      : "#2563eb",
                  color: "#ffffff",
                  fontSize: "15px",
                  fontWeight: 700,
                  letterSpacing: "0.01em",
                  cursor:
                    busyLeaseId !== null || loading
                      ? "not-allowed"
                      : "pointer",
                  boxShadow:
                    "0 4px 12px rgba(37, 99, 235, 0.22)",
                  opacity:
                    busyLeaseId !== null &&
                    busyLeaseId !== lease.id
                      ? 0.65
                      : 1,
                  transition:
                    "background 150ms ease, transform 150ms ease, box-shadow 150ms ease",
                }}
              >
                <span aria-hidden="true">
                  {busyLeaseId === lease.id ? "◌" : "↗"}
                </span>

                {busyLeaseId === lease.id
                  ? "Processing Payment…"
                  : "Pay Monthly Rent"}
              </button>

              {/* Initiate move-out button */}
              <button
                type="button"
                className="initiate-moveout-button"
                onClick={() =>
                  handleInitiateMoveOut(lease.id)
                }
                disabled={
                  busyLeaseId !== null || loading
                }
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                  width: "100%",
                  maxWidth: "280px",
                  marginTop: "10px",
                  padding: "13px 20px",
                  border: "1px solid #c2410c",
                  borderRadius: "10px",
                  background:
                    busyLeaseId === lease.id
                      ? "#9a3412"
                      : "#ea580c",
                  color: "#ffffff",
                  fontSize: "15px",
                  fontWeight: 700,
                  letterSpacing: "0.01em",
                  cursor:
                    busyLeaseId !== null || loading
                      ? "not-allowed"
                      : "pointer",
                  boxShadow:
                    "0 4px 12px rgba(234, 88, 12, 0.22)",
                  opacity:
                    busyLeaseId !== null &&
                    busyLeaseId !== lease.id
                      ? 0.65
                      : 1,
                  transition:
                    "background 150ms ease, transform 150ms ease, box-shadow 150ms ease",
                }}
              >
                <span aria-hidden="true">🏠</span>
                Initiate Move-Out
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}