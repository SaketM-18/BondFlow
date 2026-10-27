import { useEffect, useRef, useState } from "react";
import { useAccount, useChainId, usePublicClient, useWriteContract } from "wagmi";
import { formatEther, parseEther } from "viem";
import bondFlowAbi from "../abi-BondFlow-temp.json";
import { BONDFLOW_ADDRESS, BONDFLOW_CHAIN_ID } from "../contracts/bondFlowConfig";

const ETH_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd";

function formatUSD(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatETH(value) {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(6)} ETH`;
}

function usdToContractUnits(value) {
  const [wholePart, decimalPart = ""] = String(value).split(".");
  const paddedDecimals = decimalPart.padEnd(8, "0");

  if (paddedDecimals.length > 8) {
    throw new Error("USD amounts cannot have more than 8 decimal places.");
  }

  return BigInt(wholePart) * 100000000n + BigInt(paddedDecimals || "0");
}

// SHA-256 using the browser's built-in Web Crypto API.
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

export default function LandlordLeaseCreation({ onLeaseCreated }) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const fileInputRef = useRef(null);

  const [tenantAddress, setTenantAddress] = useState("");
  const [rentUSD, setRentUSD] = useState("");
  const [depositUSD, setDepositUSD] = useState("");
  const [video, setVideo] = useState(null);
  const [videoHash, setVideoHash] = useState("");
  const [hashing, setHashing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [price, setPrice] = useState(null);
  const [priceUpdatedAt, setPriceUpdatedAt] = useState(null);
  const [priceError, setPriceError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");

  // Landlord inspection and refund workflow.
  const [inspectionLeases, setInspectionLeases] = useState([]);
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [inspectionBusyLeaseId, setInspectionBusyLeaseId] = useState(null);
  const [inspectionError, setInspectionError] = useState("");
  const [inspectionNotice, setInspectionNotice] = useState("");
  const [claimAmounts, setClaimAmounts] = useState({});
  const [damageFiles, setDamageFiles] = useState({});
  const [damageHashes, setDamageHashes] = useState({});
  const [hashingDamageLeaseId, setHashingDamageLeaseId] = useState(null);

  // Fetch a live market price for the UI. This is NOT the Chainlink oracle.
  useEffect(() => {
    let active = true;

    async function loadPrice() {
      try {
        const response = await fetch(ETH_PRICE_URL);

        if (!response.ok) {
          throw new Error("The ETH price service is temporarily unavailable.");
        }

        const data = await response.json();
        const ethUSD = Number(data?.ethereum?.usd);

        if (!Number.isFinite(ethUSD) || ethUSD <= 0) {
          throw new Error("The price service returned an invalid ETH price.");
        }

        if (active) {
          setPrice(ethUSD);
          setPriceUpdatedAt(new Date());
          setPriceError("");
        }
      } catch {
        if (active) {
          setPriceError("Unable to refresh the live ETH price.");
        }
      }
    }

    loadPrice();
    const intervalId = window.setInterval(loadPrice, 30_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  // Load this landlord's leases that are waiting for move-out inspection.
  const loadInspectionLeases = async () => {
    if (!isConnected || !address || chainId !== BONDFLOW_CHAIN_ID || !publicClient) {
      setInspectionLeases([]);
      return;
    }

    setInspectionLoading(true);
    setInspectionError("");

    try {
      const nextId = await publicClient.readContract({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "nextLeaseId",
      });

      const results = [];
      for (let id = 1; id < Number(nextId); id += 1) {
        try {
          const lease = await publicClient.readContract({
            address: BONDFLOW_ADDRESS,
            abi: bondFlowAbi,
            functionName: "getLease",
            args: [BigInt(id)],
          });

          if (
            lease.landlord.toLowerCase() === address.toLowerCase() &&
            Number(lease.status) === 2
          ) {
            results.push({
              id,
              landlord: lease.landlord,
              tenant: lease.tenant,
              status: Number(lease.status),
              depositUSD: lease.depositUSD,
              depositWeiLocked: lease.depositWeiLocked,
              moveOutInitiatedAt: Number(lease.moveOutInitiatedAt),
              disputeDeadline: Number(lease.disputeDeadline),
              claimedDeductionWei: lease.claimedDeductionWei,
              damageClaimHash: lease.damageClaimHash,
            });
          }
        } catch (readError) {
          console.warn(`Could not inspect lease ${id}:`, readError);
        }
      }

      setInspectionLeases(results);
    } catch (readError) {
      console.error("Could not load move-out inspections:", readError);
      setInspectionError(
        readError.shortMessage ||
          readError.message ||
          "Could not load pending move-out inspections."
      );
    } finally {
      setInspectionLoading(false);
    }
  };

  useEffect(() => {
    loadInspectionLeases();
    // loadInspectionLeases is intentionally recreated when this component renders;
    // these wallet/network dependencies determine when the list needs refreshing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, chainId, isConnected, publicClient]);

  async function handleApproveFullRefund(leaseId) {
    setInspectionError("");
    setInspectionNotice("");

    if (!isConnected || !address) {
      setInspectionError("Connect the landlord wallet first.");
      return;
    }
    if (chainId !== BONDFLOW_CHAIN_ID) {
      setInspectionError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    setInspectionBusyLeaseId(leaseId);
    try {
      setInspectionNotice(`Submitting full refund for Lease #${leaseId}…`);
      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "approveFullRefund",
        args: [BigInt(leaseId)],
        chainId: BONDFLOW_CHAIN_ID,
      });

      setInspectionNotice(`Transaction submitted (${hash.slice(0, 10)}…). Waiting for confirmation…`);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("The full-refund transaction failed.");
      }

      setInspectionNotice(`Full refund approved for Lease #${leaseId}.`);
      await loadInspectionLeases();
    } catch (err) {
      console.error("Full refund approval failed:", err);
      setInspectionError(
        err.shortMessage || err.message || "Could not approve the full refund."
      );
    } finally {
      setInspectionBusyLeaseId(null);
    }
  }

  async function handleDamageFileChange(leaseId, file) {
    setInspectionError("");
    setDamageFiles((previous) => ({ ...previous, [leaseId]: file || null }));
    setDamageHashes((previous) => ({ ...previous, [leaseId]: "" }));

    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setInspectionError("Choose an image file for the damage evidence.");
      setDamageFiles((previous) => ({ ...previous, [leaseId]: null }));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setInspectionError("Choose an image smaller than 20 MB.");
      setDamageFiles((previous) => ({ ...previous, [leaseId]: null }));
      return;
    }

    setHashingDamageLeaseId(leaseId);
    try {
      const hash = await sha256File(file);
      setDamageHashes((previous) => ({ ...previous, [leaseId]: hash }));
    } catch (err) {
      setInspectionError(err.message || "Could not hash the damage image.");
    } finally {
      setHashingDamageLeaseId(null);
    }
  }

  async function handleSubmitDamageClaim(leaseId) {
    setInspectionError("");
    setInspectionNotice("");

    if (!isConnected || !address) {
      setInspectionError("Connect the landlord wallet first.");
      return;
    }
    if (chainId !== BONDFLOW_CHAIN_ID) {
      setInspectionError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    const amountText = claimAmounts[leaseId] || "";
    const damageHash = damageHashes[leaseId] || "";
    if (!amountText || !Number.isFinite(Number(amountText)) || Number(amountText) <= 0) {
      setInspectionError("Enter a damage deduction greater than 0 ETH.");
      return;
    }
    if (!/^[a-fA-F0-9]{64}$/.test(damageHash)) {
      setInspectionError("Select a damage image and wait for its SHA-256 hash.");
      return;
    }

    setInspectionBusyLeaseId(leaseId);
    try {
      const claimWei = parseEther(amountText);
      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "claimDeduction",
        args: [BigInt(leaseId), claimWei, `0x${damageHash}`],
        chainId: BONDFLOW_CHAIN_ID,
      });

      setInspectionNotice(`Damage claim submitted (${hash.slice(0, 10)}…). Waiting for confirmation…`);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("The damage-claim transaction failed.");
      }

      setInspectionNotice(`Damage claim submitted for Lease #${leaseId}. The lease is now in the contract's dispute workflow.`);
      await loadInspectionLeases();
    } catch (err) {
      console.error("Damage claim failed:", err);
      setInspectionError(
        err.shortMessage || err.message || "Could not submit the damage claim."
      );
    } finally {
      setInspectionBusyLeaseId(null);
    }
  }

  async function processVideo(file) {
    setError("");
    setSuccess("");
    setVideoHash("");

    if (!file) {
      setVideo(null);
      return;
    }

    if (!file.type.startsWith("video/")) {
      setVideo(null);
      setError("Please select a video file.");
      return;
    }

    // Avoid accidentally loading extremely large videos into browser memory.
    const maxSizeBytes = 100 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setVideo(null);
      setError("For this browser-based demo, choose a video smaller than 100 MB.");
      return;
    }

    setVideo(file);
    setHashing(true);

    try {
      const hash = await sha256File(file);
      setVideoHash(hash);
    } catch (err) {
      setError(err.message || "Could not generate the video hash.");
    } finally {
      setHashing(false);
    }
  }

  function handleFileInput(event) {
    processVideo(event.target.files?.[0]);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    processVideo(event.dataTransfer.files?.[0]);
  }


  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    // 1. Check wallet connection
    if (!isConnected || !address) {
      setError("Connect your landlord wallet first.");
      return;
    }

    // 2. Ensure the wallet is connected to our local Anvil network
    if (chainId !== BONDFLOW_CHAIN_ID) {
      setError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    if (!publicClient) {
      setError("Blockchain client is unavailable.");
      return;
    }

    // 3. Validate the tenant wallet address
    const tenant = tenantAddress.trim();

    if (!/^0x[a-fA-F0-9]{40}$/.test(tenant)) {
      setError("Enter a valid 42-character Ethereum wallet address.");
      return;
    }

    if (tenant.toLowerCase() === address.toLowerCase()) {
      setError("The tenant and landlord must use different wallet addresses.");
      return;
    }

    // 4. Validate rent and deposit
    const rent = Number(rentUSD);
    const deposit = Number(depositUSD);

    if (!Number.isFinite(rent) || rent <= 0) {
      setError("Monthly rent must be greater than $0.");
      return;
    }

    if (!Number.isFinite(deposit) || deposit <= 0) {
      setError("The security deposit must be greater than $0.");
      return;
    }

    // 5. Ensure the video has been selected and hashed
    if (!video || !videoHash || hashing) {
      setError("Select a video and wait for its SHA-256 hash to finish.");
      return;
    }

    setSubmitting(true);

    try {
      // Convert USD amounts to 8-decimal contract units without floating-point math.
      const rentUnits = usdToContractUnits(rentUSD);
      const depositUnits = usdToContractUnits(depositUSD);

      // The SHA-256 hash is 32 bytes, represented as a 0x-prefixed bytes32.
      const conditionHash = `0x${videoHash}`;

      // 6. Submit the createLease transaction to BondFlow
      setSuccess("Submitting lease transaction…");

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "createLease",
        args: [tenant, rentUnits, depositUnits, conditionHash],
        chainId: BONDFLOW_CHAIN_ID,
      });

      // 7. Wait until Anvil confirms the transaction
      setSuccess(`Transaction submitted (${hash.slice(0, 10)}…). Waiting for confirmation…`);

      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      if (receipt.status !== "success") {
        throw new Error("The lease transaction reverted.");
      }

      // 8. Save the lease information for the existing frontend callback
      const leaseDraft = {
        tenantAddress: tenant,
        landlordAddress: address,
        rentUSD: rent,
        depositUSD: deposit,
        videoName: video.name,
        videoSizeBytes: video.size,
        videoSha256: videoHash,
        ethUsdPrice: price,
        rentETH: price ? rent / price : null,
        depositETH: price ? deposit / price : null,
        transactionHash: hash,
        blockNumber: Number(receipt.blockNumber),
        chainId: BONDFLOW_CHAIN_ID,
        createdAt: new Date().toISOString(),
      };

      if (onLeaseCreated) {
        try {
          await onLeaseCreated(leaseDraft);
        } catch (callbackError) {
          console.error("Lease was created on-chain, but the UI callback failed:", callbackError);
        }
      }

      // 9. Show successful confirmation
      setSuccess(`Lease created successfully! Transaction: ${hash}`);
      console.log("BondFlow lease created:", leaseDraft);
    } catch (err) {
      console.error("BondFlow createLease failed:", err);
      setError(
        err.shortMessage ||
        err.message ||
        "Failed to create the lease on-chain."
      );
    } finally {
      setSubmitting(false);
    }
  }


  const rent = Number(rentUSD);
  const deposit = Number(depositUSD);

  const rentETH =
    price && rentUSD !== "" && Number.isFinite(rent) ? rent / price : null;

  const depositETH =
    price && depositUSD !== "" && Number.isFinite(deposit)
      ? deposit / price
      : null;

  return (
    <section className="mx-auto w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
          Landlord Portal
        </p>
        <h2 className="mt-2 text-2xl font-bold text-slate-900">
          Create a Lease
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Enter the lease details and attach a video walkthrough. The video
          hash can later be supplied to the smart contract.
        </p>
      </div>

      <div className="mb-6 rounded-xl bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium text-slate-800">ETH/USD market price</span>
          <span className="text-lg font-bold text-slate-900">
            {price ? formatUSD(price) : "Loading price…"}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {priceUpdatedAt
            ? `Last updated: ${priceUpdatedAt.toLocaleTimeString()} · Refreshes every 30 seconds`
            : "Waiting for the price service."}
        </p>
        {priceError && (
          <p className="mt-2 text-sm text-amber-700" role="status">
            {priceError} Existing price, if available, is shown until refreshed.
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Indicative market data for the UI only. Final on-chain conversion must
          use the project's validated Chainlink oracle.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label
            htmlFor="tenantAddress"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Tenant wallet address
          </label>
          <input
            id="tenantAddress"
            type="text"
            value={tenantAddress}
            onChange={(event) => setTenantAddress(event.target.value)}
            placeholder="0x..."
            autoComplete="off"
            spellCheck="false"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            required
          />
          <p className="mt-1 text-xs text-slate-500">
            Enter the tenant's Ethereum-compatible address.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="rentUSD"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Monthly rent (USD)
            </label>
            <div className="flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-indigo-500">
              <span className="flex items-center bg-slate-50 px-4 text-slate-500">
                $
              </span>
              <input
                id="rentUSD"
                type="number"
                min="0.01"
                step="0.01"
                value={rentUSD}
                onChange={(event) => setRentUSD(event.target.value)}
                placeholder="1200.00"
                className="min-w-0 flex-1 px-3 py-3 outline-none"
                required
              />
            </div>
            <p className="mt-2 text-sm font-medium text-indigo-700">
              ≈ {rentETH === null ? "— ETH" : formatETH(rentETH)}
            </p>
          </div>

          <div>
            <label
              htmlFor="depositUSD"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Security deposit (USD)
            </label>
            <div className="flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-indigo-500">
              <span className="flex items-center bg-slate-50 px-4 text-slate-500">
                $
              </span>
              <input
                id="depositUSD"
                type="number"
                min="0.01"
                step="0.01"
                value={depositUSD}
                onChange={(event) => setDepositUSD(event.target.value)}
                placeholder="2400.00"
                className="min-w-0 flex-1 px-3 py-3 outline-none"
                required
              />
            </div>
            <p className="mt-2 text-sm font-medium text-indigo-700">
              ≈ {depositETH === null ? "— ETH" : formatETH(depositETH)}
            </p>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Video walkthrough
          </label>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`w-full rounded-2xl border-2 border-dashed p-7 text-center transition ${
              dragging
                ? "border-indigo-500 bg-indigo-50"
                : "border-slate-300 bg-slate-50 hover:border-indigo-400"
            }`}
          >
            <span className="text-3xl" aria-hidden="true">
              🎥
            </span>
            <span className="mt-3 block font-semibold text-slate-800">
              Drag and drop a video here
            </span>
            <span className="mt-1 block text-sm text-slate-500">
              or click to choose a video · maximum 100 MB
            </span>
            {video && (
              <span className="mt-3 block break-all text-sm font-medium text-indigo-700">
                Selected: {video.name}
              </span>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleFileInput}
            className="hidden"
          />

          {hashing && (
            <p className="mt-3 text-sm text-indigo-700" role="status">
              Calculating SHA-256 hash…
            </p>
          )}

          {videoHash && !hashing && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-sm font-semibold text-emerald-800">
                SHA-256 hash generated
              </p>
              <code className="mt-2 block break-all text-xs text-slate-700">
                {videoHash}
              </code>
              <p className="mt-2 text-xs text-slate-500">
                64 hexadecimal characters (32 bytes).
              </p>
            </div>
          )}
        </div>

        {error && (
          <p
            className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
            role="alert"
          >
            {error}
          </p>
        )}

        {success && (
          <p
            className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700"
            role="status"
          >
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || hashing}
          className="w-full rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Creating Lease…" : "Create Lease"}
        </button>

        <p className="text-xs leading-5 text-slate-500">
        Lease creation submits a transaction to the BondFlow smart contract on your connected network. The walkthrough video stays in your browser; only its SHA-256 hash is recorded on-chain.
        </p>
      </form>

      {/* Landlord move-out inspection and refund panel. */}
      <div className="mt-10 border-t border-slate-200 pt-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
              Move-Out Review
            </p>
            <h3 className="mt-2 text-xl font-bold text-slate-900">
              Inspect &amp; Refund
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Review leases whose tenants have initiated move-out. Approve a full refund or submit a damage claim with an image hash.
            </p>
          </div>
          <button
            type="button"
            onClick={loadInspectionLeases}
            disabled={inspectionLoading || inspectionBusyLeaseId !== null}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {inspectionLoading ? "Refreshing…" : "Refresh inspections"}
          </button>
        </div>

        {chainId !== BONDFLOW_CHAIN_ID && (
          <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Switch your wallet to Anvil Local (Chain ID 31337) to manage move-outs.
          </p>
        )}
        {inspectionError && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {inspectionError}
          </p>
        )}
        {inspectionNotice && (
          <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
            {inspectionNotice}
          </p>
        )}

        {inspectionLoading && (
          <p className="mt-4 text-sm text-slate-600">Loading pending move-out leases from the blockchain…</p>
        )}
        {!inspectionLoading && !inspectionError && inspectionLeases.length === 0 && (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            No leases are currently waiting for move-out inspection for this landlord wallet.
          </p>
        )}

        <div className="mt-5 space-y-5">
          {inspectionLeases.map((lease) => (
            <article key={lease.id} className="rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h4 className="text-lg font-bold text-slate-900">Lease #{lease.id}</h4>
                  <p className="mt-1 break-all text-sm text-slate-600">Tenant: {lease.tenant}</p>
                  <p className="mt-2 text-sm text-slate-700">
                    <strong>Locked deposit:</strong> {formatETH(Number(formatEther(lease.depositWeiLocked)))}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    <strong>Dispute deadline:</strong>{" "}
                    {lease.disputeDeadline > 0
                      ? new Date(lease.disputeDeadline * 1000).toLocaleString()
                      : "Not available"}
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                  Move-out pending
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleApproveFullRefund(lease.id)}
                disabled={inspectionBusyLeaseId !== null || inspectionLoading || chainId !== BONDFLOW_CHAIN_ID}
                className="mt-5 w-full rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {inspectionBusyLeaseId === lease.id ? "Processing…" : "Approve Full Refund"}
              </button>

              <div className="mt-5 rounded-xl bg-slate-50 p-4">
                <h5 className="font-semibold text-slate-900">Submit a Damage Claim</h5>
                <p className="mt-1 text-sm text-slate-600">
                  Enter the deduction in ETH and select an image. Its SHA-256 hash is submitted on-chain; the image itself is not uploaded by this component.
                </p>

                <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor={`claim-amount-${lease.id}`}>
                  Deduction amount (ETH)
                </label>
                <input
                  id={`claim-amount-${lease.id}`}
                  type="number"
                  min="0.000000000000000001"
                  step="any"
                  value={claimAmounts[lease.id] || ""}
                  onChange={(event) => setClaimAmounts((previous) => ({ ...previous, [lease.id]: event.target.value }))}
                  placeholder="0.01"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 sm:max-w-sm"
                />

                <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor={`damage-image-${lease.id}`}>
                  Damage evidence image
                </label>
                <input
                  id={`damage-image-${lease.id}`}
                  type="file"
                  accept="image/*"
                  onChange={(event) => handleDamageFileChange(lease.id, event.target.files?.[0] || null)}
                  className="mt-1 block w-full text-sm text-slate-700"
                />
                {damageFiles[lease.id] && (
                  <p className="mt-2 break-all text-xs text-slate-600">Selected: {damageFiles[lease.id].name}</p>
                )}
                {hashingDamageLeaseId === lease.id && (
                  <p className="mt-2 text-sm text-indigo-700" role="status">Calculating image SHA-256 hash…</p>
                )}
                {damageHashes[lease.id] && hashingDamageLeaseId !== lease.id && (
                  <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-xs font-semibold text-emerald-800">Damage image hash ready</p>
                    <code className="mt-1 block break-all text-xs text-slate-700">{damageHashes[lease.id]}</code>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleSubmitDamageClaim(lease.id)}
                  disabled={inspectionBusyLeaseId !== null || inspectionLoading || hashingDamageLeaseId === lease.id || chainId !== BONDFLOW_CHAIN_ID}
                  className="mt-4 w-full rounded-xl bg-amber-600 px-4 py-3 font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {inspectionBusyLeaseId === lease.id ? "Submitting Claim…" : "Submit Damage Claim"}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}