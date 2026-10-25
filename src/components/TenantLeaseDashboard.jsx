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
} from "../contracts/bondFlowConfig";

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

export default function TenantLeaseDashboard() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({
    chainId: BONDFLOW_CHAIN_ID,
  });
  const { writeContractAsync } = useWriteContract();

  const [leases, setLeases] = useState([]);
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

  const loadLeases = useCallback(async () => {
    if (!isConnected || !address) {
      setLeases([]);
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

    try {
      // The current contract exposes getLease(id), but no function that
      // returns every lease. Read the nextLeaseId counter to find the range.
      const nextId = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "nextLeaseId",
      });

      const count = Number(nextId);
      const results = [];

      // Lease IDs start at zero and nextLeaseId is the next unused ID.
      for (let id = 0; id < count; id += 1) {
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

  useEffect(() => {
    loadLeases();
  }, [loadLeases]);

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

    if (lease.tenant.toLowerCase() !== address.toLowerCase()) {
      setError("The connected wallet is not the tenant for this lease.");
      return;
    }

    setBusyLeaseId(lease.id);

    try {
      // Read the exact deposit amount required by the contract's ETH/USD oracle.
      const requiredWei = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "getEthAmountFromUSD",
        args: [lease.depositUSD],
      });

      setNotice("Submitting deposit transaction…");
      showToast("pending", "Confirm the security deposit in your wallet.", 0);

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "signAndDeposit",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(`Transaction sent (${hash.slice(0, 10)}…). Waiting for confirmation…`);
      showToast("pending", `Deposit transaction broadcast: ${hash.slice(0, 10)}…`, 0);

      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status !== "success") {
        throw new Error("The deposit transaction reverted.");
      }

      setNotice(
        `Lease #${lease.id} activated successfully! Transaction: ${hash}`
      );
      showToast("success", `Lease #${lease.id} activated successfully.`);

      await loadLeases();
    } catch (transactionError) {
      console.error("Sign & Deposit failed:", transactionError);
      const message = transactionError.shortMessage || transactionError.message || "Sign & Deposit failed.";
      setError(message);
      showToast("error", message);
    } finally {
      setBusyLeaseId(null);
    }
  }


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

    if (lease.tenant.toLowerCase() !== address.toLowerCase()) {
      setError("The connected wallet is not the tenant for this lease.");
      return;
    }

    if (lease.status !== 1) {
      setError("Rent can only be paid for an active lease.");
      return;
    }

    setBusyLeaseId(lease.id);

    try {
      // Calculate the ETH required for this month's rent.
      const requiredWei = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "getEthAmountFromUSD",
        args: [lease.rentUSD],
      });

      setNotice("Submitting monthly rent payment...");
      showToast("pending", "Confirm the monthly rent payment in your wallet.", 0);

      // Submit the rent payment transaction.
      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "payMonthlyRent",
        args: [BigInt(lease.id)],
        value: requiredWei,
        chainId: BONDFLOW_CHAIN_ID,
      });

      setNotice(`Transaction submitted (${hash.slice(0, 10)}…). Waiting for confirmation...`);
      showToast("pending", `Rent transaction broadcast: ${hash.slice(0, 10)}…`, 0);

      // Wait until Anvil confirms the transaction.
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status !== "success") {
        throw new Error("The rent payment transaction failed.");
      }

      setNotice(`Monthly rent paid successfully for Lease #${lease.id}!`);
      showToast("success", `Monthly rent paid for Lease #${lease.id}.`);

      // Refresh the lease information from the blockchain.
      await loadLeases();
    } catch (transactionError) {
      console.error("Rent payment failed:", transactionError);

      const message = transactionError.shortMessage || transactionError.message || "Monthly rent payment failed.";
      setError(message);
      showToast("error", message);
    } finally {
      setBusyLeaseId(null);
    }
  }

  if (!isConnected) {
    return (
      <section className="portal-card">
        <h3>Tenant Leases</h3>
        <p>Connect the tenant wallet to view leases assigned to it.</p>
      </section>
    );
  }

  return (
    <section className="portal-card tenant-leases">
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
            background: toast.type === "success" ? "#166534" : toast.type === "error" ? "#991b1b" : "#1e3a8a",
            boxShadow: "0 10px 30px rgba(0,0,0,0.22)",
            fontSize: "14px",
            lineHeight: 1.5,
            overflowWrap: "anywhere"
          }}
        >
          <strong style={{ display: "block", marginBottom: "3px" }}>
            {toast.type === "success" ? "Transaction confirmed" : toast.type === "error" ? "Transaction failed" : "Transaction in progress"}
          </strong>
          {toast.message}
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification" style={{ marginLeft: "12px", color: "inherit", background: "transparent", border: 0, cursor: "pointer", fontSize: "18px" }}>×</button>
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="small-label">ON-CHAIN RENTAL AGREEMENTS</span>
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
        Connected tenant: <strong>{shortenAddress(address)}</strong>
      </p>

      {chainId !== BONDFLOW_CHAIN_ID && (
        <p role="alert">
          Switch MetaMask to Anvil Local (Chain ID 31337).
        </p>
      )}

      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      {loading && <p>Loading leases from the blockchain…</p>}

      {!loading && !error && leases.length === 0 && (
        <p>
          No leases were found for this wallet. Make sure this is the exact
          tenant address entered when the landlord created the lease.
        </p>
      )}

      {leases.map((lease) => (
        <article className="portal-card" key={lease.id}>
          <h4>Lease #{lease.id}</h4>

          <p>
            <strong>Status:</strong>{" "}
            {STATUS_NAMES[lease.status] ?? "Unknown"}
          </p>

          <p>
            <strong>Landlord:</strong> {shortenAddress(lease.landlord)}
          </p>

          <p>
            <strong>Monthly rent:</strong> {formatUSD(lease.rentUSD)}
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

          {lease.status === 1 && (
  <div>
    <p>
      Rent payments recorded: {lease.totalRentPaymentsCount}
    </p>

    <button
      type="button"
      className="pay-rent-button"
      onClick={() => handlePayRent(lease)}
      disabled={busyLeaseId !== null || loading}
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
        background: busyLeaseId === lease.id ? "#64748b" : "#2563eb",
        color: "#ffffff",
        fontSize: "15px",
        fontWeight: 700,
        letterSpacing: "0.01em",
        cursor: busyLeaseId !== null || loading ? "not-allowed" : "pointer",
        boxShadow: "0 4px 12px rgba(37, 99, 235, 0.22)",
        opacity: busyLeaseId !== null && busyLeaseId !== lease.id ? 0.65 : 1,
        transition: "background 150ms ease, transform 150ms ease, box-shadow 150ms ease"
      }}
    >
      <span aria-hidden="true">{busyLeaseId === lease.id ? "◌" : "↗"}</span>
      {busyLeaseId === lease.id ? "Processing Payment…" : "Pay Monthly Rent"}
    </button>
  </div>
)}
        </article>
      ))}
    </section>
  );
}
