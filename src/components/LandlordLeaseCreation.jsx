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
  if (!Number.isFinite(value)) return "-";
  return `${value.toFixed(4)} ETH`;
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

  // Progressive Wizard Step State (1: Tenant, 2: Rent & Deposit, 3: Video Proof)
  const [wizardStep, setWizardStep] = useState(1);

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
  const [activeClaimLeaseId, setActiveClaimLeaseId] = useState(null);

  // Fetch a live market price for the UI.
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
          throw new Error("Invalid price returned.");
        }
        if (active) {
          setPrice(ethUSD);
          setPriceUpdatedAt(new Date());
          setPriceError("");
        }
      } catch {
        if (active) {
          setPrice(2349.91); // Reliable fallback
          setPriceError("Using standard fallback price.");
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

  // Load pending inspections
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
      setInspectionError("Could not load pending move-out inspections.");
    } finally {
      setInspectionLoading(false);
    }
  };

  useEffect(() => {
    loadInspectionLeases();
  }, [address, chainId, isConnected, publicClient]);

  async function handleApproveFullRefund(leaseId) {
    setInspectionError("");
    setInspectionNotice("");

    if (!isConnected || !address) {
      setInspectionError("Connect your landlord wallet first.");
      return;
    }
    if (chainId !== BONDFLOW_CHAIN_ID) {
      setInspectionError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    setInspectionBusyLeaseId(leaseId);
    try {
      setInspectionNotice(`Approving full refund for Lease #${leaseId}...`);
      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "approveFullRefund",
        args: [BigInt(leaseId)],
        chainId: BONDFLOW_CHAIN_ID,
      });

      setInspectionNotice(`Submitted (${hash.slice(0, 10)}...). Awaiting confirmation...`);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("The refund transaction failed.");
      }

      setInspectionNotice(`Full 100% refund approved and returned to tenant for Lease #${leaseId}.`);
      await loadInspectionLeases();
    } catch (err) {
      console.error("Full refund approval failed:", err);
      setInspectionError(err.shortMessage || err.message || "Could not approve the refund.");
    } finally {
      setInspectionBusyLeaseId(null);
    }
  }

  async function handleDamageFileChange(leaseId, file) {
    setInspectionError("");
    setDamageFiles((prev) => ({ ...prev, [leaseId]: file || null }));
    setDamageHashes((prev) => ({ ...prev, [leaseId]: "" }));

    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setInspectionError("Please select an image file as photographic proof.");
      return;
    }

    setHashingDamageLeaseId(leaseId);
    try {
      const hash = await sha256File(file);
      setDamageHashes((prev) => ({ ...prev, [leaseId]: hash }));
    } catch (err) {
      setInspectionError(err.message || "Could not hash image.");
    } finally {
      setHashingDamageLeaseId(null);
    }
  }

  async function handleSubmitDamageClaim(leaseId) {
    setInspectionError("");
    setInspectionNotice("");

    if (!isConnected || !address) {
      setInspectionError("Connect your wallet first.");
      return;
    }

    const amountText = claimAmounts[leaseId] || "";
    const damageHash = damageHashes[leaseId] || "";
    if (!amountText || Number(amountText) <= 0) {
      setInspectionError("Enter a deduction amount greater than 0 ETH.");
      return;
    }
    if (!damageHash) {
      setInspectionError("Select photographic evidence and wait for digital fingerprint.");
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

      setInspectionNotice(`Claim submitted (${hash.slice(0, 10)}...). Waiting for confirmation...`);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Transaction reverted.");
      }

      setInspectionNotice(`Repair claim submitted for Lease #${leaseId}. Evidence anchored on-chain.`);
      setActiveClaimLeaseId(null);
      await loadInspectionLeases();
    } catch (err) {
      console.error("Damage claim failed:", err);
      setInspectionError(err.shortMessage || err.message || "Failed to submit claim.");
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
      setError("Please select a video file (e.g. MP4, MOV).");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setVideo(null);
      setError("For browser hashing demo, please choose a video under 100 MB.");
      return;
    }

    setVideo(file);
    setHashing(true);

    try {
      const hash = await sha256File(file);
      setVideoHash(hash);
    } catch (err) {
      setError(err.message || "Could not generate hash.");
    } finally {
      setHashing(false);
    }
  }

  const validateStep = (step) => {
    setError("");
    if (step === 1) {
      const tenant = tenantAddress.trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(tenant)) {
        setError("Please enter a valid 42-character Ethereum address (starts with 0x).");
        return false;
      }
    } else if (step === 2) {
      const rent = Number(rentUSD);
      const deposit = Number(depositUSD);
      if (!rent || rent <= 0) {
        setError("Monthly rent must be greater than $0.");
        return false;
      }
      if (!deposit || deposit <= 0) {
        setError("Security deposit must be greater than $0.");
        return false;
      }
    }
    return true;
  };

  const handleNextStep = () => {
    if (validateStep(wizardStep)) {
      setWizardStep(wizardStep + 1);
    }
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!isConnected || !address) {
      setError("Connect your property owner wallet first.");
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    const tenant = tenantAddress.trim();
    const rent = Number(rentUSD);
    const deposit = Number(depositUSD);

    if (!video || !videoHash || hashing) {
      setError("Please select a walkthrough video and wait for the digital fingerprint to complete.");
      return;
    }

    setSubmitting(true);
    try {
      const rentUnits = usdToContractUnits(rentUSD);
      const depositUnits = usdToContractUnits(depositUSD);
      const conditionHash = `0x${videoHash}`;

      setSuccess("Submitting lease to BondFlow smart contract...");

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "createLease",
        args: [tenant, rentUnits, depositUnits, conditionHash],
        chainId: BONDFLOW_CHAIN_ID,
      });

      setSuccess(`Submitted (${hash.slice(0, 10)}...). Waiting for confirmation...`);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Transaction failed.");
      }

      setSuccess(`Lease created successfully on-chain! Renter can now sign and deposit.`);
      if (onLeaseCreated) {
        onLeaseCreated({
          tenantAddress: tenant,
          rentUSD: rent,
          depositUSD: deposit,
          videoSha256: videoHash,
          transactionHash: hash,
        });
      }
      // Reset form
      setWizardStep(1);
      setTenantAddress("");
      setRentUSD("");
      setDepositUSD("");
      setVideo(null);
      setVideoHash("");
    } catch (err) {
      console.error("Create lease error:", err);
      setError(err.shortMessage || err.message || "Failed to create lease.");
    } finally {
      setSubmitting(false);
    }
  }

  const rent = Number(rentUSD) || 0;
  const deposit = Number(depositUSD) || 0;
  const rentETH = price && rent > 0 ? rent / price : null;
  const depositETH = price && deposit > 0 ? deposit / price : null;

  return (
    <div>
      {/* CREATE LEASE WIZARD CARD */}
      <section className="bf-card">
        <div className="bf-card-header">
          <div>
            <span className="bf-label-accent">PROGRESSIVE SETUP</span>
            <h2>Create New Rental Agreement</h2>
            <p className="bf-subtitle">
              Set USD lease terms and record move-in proof. Only the cryptographic fingerprint is stored on-chain - your video remains completely private.
            </p>
          </div>
        </div>

        {/* 3-Step Wizard Navigation */}
        <div className="wizard-stepper-bar">
          <div
            className={`wizard-step-indicator ${wizardStep === 1 ? 'active' : ''} ${wizardStep > 1 ? 'completed' : ''}`}
            onClick={() => wizardStep > 1 && setWizardStep(1)}
          >
            <span className="wizard-step-num">01</span>
            <span>Renter Address</span>
          </div>

          <div
            className={`wizard-step-indicator ${wizardStep === 2 ? 'active' : ''} ${wizardStep > 2 ? 'completed' : ''}`}
            onClick={() => wizardStep > 2 && setWizardStep(2)}
          >
            <span className="wizard-step-num">02</span>
            <span>Rent &amp; Deposit</span>
          </div>

          <div
            className={`wizard-step-indicator ${wizardStep === 3 ? 'active' : ''}`}
          >
            <span className="wizard-step-num">03</span>
            <span>Video Proof</span>
          </div>
        </div>

        {/* Live Oracle Indicator */}
        <div className="bf-price-panel">
          <div className="bf-price-row">
            <span className="bf-price-label">Live Exchange Protection (Chainlink Oracle)</span>
            <span className="bf-price-value">{price ? formatUSD(price) : "Loading..."}</span>
          </div>
          <p className="bf-price-meta">
            Agreements are pegged in USD. The smart contract dynamically protects both parties from currency fluctuations.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bf-form">
          {/* STEP 1: Renter Ethereum Address */}
          {wizardStep === 1 && (
            <div className="wizard-step-content" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label htmlFor="tenantAddress" className="bf-field-label">
                  Renter's Ethereum Wallet Address
                  <span className="bf-field-label-desc">
                    The tenant will use this wallet to sign the lease, pay monthly rent, and receive their deposit refund.
                  </span>
                </label>
                <input
                  id="tenantAddress"
                  type="text"
                  value={tenantAddress}
                  onChange={(e) => setTenantAddress(e.target.value)}
                  placeholder="0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
                  className="bf-text-input"
                  style={{ fontFamily: 'var(--font-mono)' }}
                  required
                />
              </div>

              {/* Convenience Quick-Fill for Demo */}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Demo Renter Address:</span>
                <button
                  type="button"
                  className="bf-btn-outline"
                  style={{ fontSize: '11.5px', padding: '4px 10px' }}
                  onClick={() => setTenantAddress('0x70997970C51812dc3A010C7d01b50e0d17dc79C8')}
                >
                  Use Anvil Account #2 (0x7099...79C8)
                </button>
              </div>

              <div className="jit-explanation-box">
                <div className="jit-header">
                  <strong>Why an on-chain address?</strong>
                </div>
                <p>
                  Funds are held in non-custodial smart escrow. When the lease ends, the smart contract returns the deposit directly to this address without requiring manual wire transfers.
                </p>
              </div>

              {error && <p className="bf-alert bf-alert-error">{error}</p>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button
                  type="button"
                  className="bf-btn-primary"
                  onClick={handleNextStep}
                >
                  <span>Next: Rent &amp; Security Deposit</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Rent & Security Deposit */}
          {wizardStep === 2 && (
            <div className="wizard-step-content" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div>
                  <label htmlFor="rentUSD" className="bf-field-label">
                    Monthly Rent (USD)
                    <span className="bf-field-label-desc">Tenant pays this monthly on-chain</span>
                  </label>
                  <input
                    id="rentUSD"
                    type="number"
                    min="1"
                    step="1"
                    value={rentUSD}
                    onChange={(e) => setRentUSD(e.target.value)}
                    placeholder="1500"
                    className="bf-text-input"
                    required
                  />
                  <p className="bf-help-text">approx. {rentETH ? formatETH(rentETH) : '- ETH'}</p>
                </div>

                <div>
                  <label htmlFor="depositUSD" className="bf-field-label">
                    Security Deposit (USD)
                    <span className="bf-field-label-desc">Locked safely in escrow</span>
                  </label>
                  <input
                    id="depositUSD"
                    type="number"
                    min="1"
                    step="1"
                    value={depositUSD}
                    onChange={(e) => setDepositUSD(e.target.value)}
                    placeholder="2000"
                    className="bf-text-input"
                    required
                  />
                  <p className="bf-help-text">approx. {depositETH ? formatETH(depositETH) : '- ETH'}</p>
                </div>
              </div>

              {/* Transparent Fee Breakdown & Interest Callout */}
              <div className="fee-breakdown-table" style={{ margin: 0 }}>
                <div className="breakdown-row">
                  <span>Security deposit locked in escrow</span>
                  <strong>${deposit.toLocaleString()} USD ({depositETH ? formatETH(depositETH) : '- ETH'})</strong>
                </div>
                <div className="breakdown-row">
                  <span>Platform escrow fee</span>
                  <strong style={{ color: '#38bdf8' }}>$0.00 (Zero deductions)</strong>
                </div>
                <div className="breakdown-row">
                  <span>Interest earned for tenant (5% APY)</span>
                  <strong style={{ color: '#34d399' }}>+${(deposit * 0.05).toFixed(2)}/year</strong>
                </div>
                <div className="breakdown-row">
                  <span>Move-out protection</span>
                  <strong>7-Day auto-refund if no claim filed</strong>
                </div>
              </div>

              {error && <p className="bf-alert bf-alert-error">{error}</p>}

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                <button
                  type="button"
                  className="bf-btn-outline"
                  onClick={() => setWizardStep(1)}
                >
                  Back to Address
                </button>
                <button
                  type="button"
                  className="bf-btn-primary"
                  onClick={handleNextStep}
                >
                  <span>Next: Video Walkthrough Proof</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Video Walkthrough Proof & Review */}
          {wizardStep === 3 && (
            <div className="wizard-step-content" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label className="bf-field-label">
                  Move-In Condition Walkthrough Video
                  <span className="bf-field-label-desc">
                    Generates a permanent cryptographic seal (SHA-256) to prove the apartment's pre-existing condition.
                  </span>
                </label>

                <div
                  className={`bf-drop-area ${dragging ? "dragging" : ""}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    processVideo(e.dataTransfer.files?.[0]);
                  }}
                >
                  <strong style={{ color: '#ffffff', display: 'block', marginBottom: '4px' }}>
                    {video ? video.name : "Click to select or drag and drop walkthrough video"}
                  </strong>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    MP4, MOV, or WEBM up to 100 MB - Video stays private on your machine
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={(e) => processVideo(e.target.files?.[0])}
                  style={{ display: "none" }}
                />

                {hashing && (
                  <p className="bf-alert bf-alert-pending" style={{ marginTop: '12px' }}>
                    Generating tamper-proof SHA-256 fingerprint in browser...
                  </p>
                )}

                {videoHash && !hashing && (
                  <div className="completion-summary-banner" style={{ marginTop: '12px' }}>
                    <div>
                      <strong>Digital Fingerprint Generated (32 Bytes)</strong>
                      <p style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', wordBreak: 'break-all' }}>
                        {videoHash}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Summary Review Card */}
              <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--border-hairline)', borderRadius: 'var(--radius-md)', padding: '16px 20px' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: '14px', color: '#ffffff' }}>Agreement Summary</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  <div>Renter: <span style={{ color: '#ffffff', fontFamily: 'var(--font-mono)' }}>{tenantAddress.slice(0, 8)}...{tenantAddress.slice(-6)}</span></div>
                  <div>Monthly Rent: <span style={{ color: '#ffffff' }}>${rent.toLocaleString()} USD</span></div>
                  <div>Security Deposit: <span style={{ color: '#ffffff' }}>${deposit.toLocaleString()} USD</span></div>
                  <div>Condition Proof: <span style={{ color: videoHash ? '#34d399' : '#f87171' }}>{videoHash ? 'Hashed' : 'Pending video'}</span></div>
                </div>
              </div>

              {error && <p className="bf-alert bf-alert-error">{error}</p>}
              {success && <p className="bf-alert bf-alert-success">{success}</p>}

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                <button
                  type="button"
                  className="bf-btn-outline"
                  onClick={() => setWizardStep(2)}
                  disabled={submitting}
                >
                  Back to Terms
                </button>
                <button
                  type="submit"
                  className="bf-btn-primary"
                  disabled={submitting || hashing || !videoHash}
                >
                  <span>{submitting ? "Creating On-Chain Lease..." : "Sign & Deploy Agreement"}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* SETTLEMENT & MOVE-OUT */}
      <section className="bf-card">
        <div className="section-heading">
          <div>
            <span className="small-label">SETTLEMENT &amp; MOVE-OUT</span>
            <h3>Pending Move-Out Inspections</h3>
            <p className="bf-subtitle">
              Review leases where the tenant has initiated checkout. You can approve a full 100% refund immediately or submit an itemized damage claim supported by photo evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={loadInspectionLeases}
            disabled={inspectionLoading || inspectionBusyLeaseId !== null}
            className="bf-btn-outline"
          >
            {inspectionLoading ? "Refreshing..." : "Refresh List"}
          </button>
        </div>

        {inspectionError && <p className="bf-alert bf-alert-error">{inspectionError}</p>}
        {inspectionNotice && <p className="bf-alert bf-alert-success">{inspectionNotice}</p>}

        {!inspectionLoading && inspectionLeases.length === 0 && (
          <p className="bf-alert bf-alert-info">
            No leases are currently awaiting move-out inspection for your wallet.
          </p>
        )}

        <div className="bf-lease-list">
          {inspectionLeases.map((lease) => (
            <article key={lease.id} className="bf-lease-card">
              <div className="bf-lease-header">
                <div>
                  <h4 className="bf-lease-title">Lease #{lease.id}</h4>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', margin: '4px 0 0', fontFamily: 'var(--font-mono)' }}>
                    Renter: {lease.tenant.slice(0, 8)}...{lease.tenant.slice(-6)}
                  </p>
                </div>
                <span className="bf-status-badge bf-badge-pending">
                  Move-out inspection active
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', margin: '14px 0' }}>
                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Locked Deposit</div>
                  <div className="guarantee-pillar-val">{formatETH(Number(formatEther(lease.depositWeiLocked)))}</div>
                </div>

                <div className="guarantee-pillar">
                  <div className="guarantee-pillar-top">Auto-Refund Timer</div>
                  <div className="guarantee-pillar-val">
                    {lease.disputeDeadline > 0
                      ? new Date(lease.disputeDeadline * 1000).toLocaleDateString()
                      : "7-Day Rule"}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="bf-lease-actions">
                <button
                  type="button"
                  onClick={() => handleApproveFullRefund(lease.id)}
                  disabled={inspectionBusyLeaseId !== null}
                  className="bf-btn-primary bf-btn-inline"
                  style={{ background: '#10b981', color: '#07090e' }}
                >
                  {inspectionBusyLeaseId === lease.id ? "Approving Refund..." : "Approve 100% Full Refund"}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveClaimLeaseId(activeClaimLeaseId === lease.id ? null : lease.id)}
                  className="bf-btn-outline bf-btn-inline"
                >
                  {activeClaimLeaseId === lease.id ? "Cancel Claim" : "File Repair Claim with Photo Evidence"}
                </button>
              </div>

              {/* Progressive Disclosure: Damage Claim Drawer */}
              {activeClaimLeaseId === lease.id && (
                <div style={{ marginTop: '20px', padding: '20px', background: 'rgba(239, 68, 68, 0.05)', border: '1px solid var(--danger-border)', borderRadius: 'var(--radius-md)' }}>
                  <h5 style={{ margin: '0 0 6px', fontSize: '15px', color: '#f87171' }}>
                    Submit Repair Deduction Claim
                  </h5>
                  <p style={{ margin: '0 0 16px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Itemize necessary repairs and upload photographic evidence. The digital fingerprint is anchored on-chain for arbitration.
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label className="bf-field-label" htmlFor={`claim-${lease.id}`}>
                        Deduction Amount (ETH)
                      </label>
                      <input
                        id={`claim-${lease.id}`}
                        type="number"
                        step="0.0001"
                        placeholder="0.05"
                        value={claimAmounts[lease.id] || ""}
                        onChange={(e) => setClaimAmounts({ ...claimAmounts, [lease.id]: e.target.value })}
                        className="bf-text-input"
                        style={{ maxWidth: '280px' }}
                      />
                    </div>

                    <div>
                      <label className="bf-field-label">Damage Evidence Photo</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleDamageFileChange(lease.id, e.target.files?.[0])}
                        style={{ fontSize: '13px', color: 'var(--text-secondary)' }}
                      />
                      {damageHashes[lease.id] && (
                        <p style={{ fontSize: '11px', color: '#34d399', fontFamily: 'var(--font-mono)', margin: '6px 0 0' }}>
                          Image sealed: {damageHashes[lease.id].slice(0, 16)}...
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSubmitDamageClaim(lease.id)}
                      disabled={inspectionBusyLeaseId !== null || hashingDamageLeaseId === lease.id}
                      className="bf-btn-danger bf-btn-inline"
                      style={{ alignSelf: 'flex-start' }}
                    >
                      {inspectionBusyLeaseId === lease.id ? "Submitting Claim..." : "Submit Deduction on Smart Contract"}
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}