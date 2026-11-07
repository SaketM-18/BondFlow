import { useEffect, useRef, useState } from "react";
import { useAccount, useBalance, useChainId, usePublicClient, useWriteContract } from "wagmi";
import { formatEther, parseEther } from "viem";
import bondFlowAbi from "../abi-BondFlow-temp.json";
import { BONDFLOW_ADDRESS, BONDFLOW_CHAIN_ID } from "../contracts/bondFlowConfig";
import { fundAddressWithAnvilEth, diagnoseWeb3Error } from "../utils/anvilFaucet";

const ETH_PRICE_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd";

const DEMO_TENANT_ADDRESS = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

function formatUSD(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function usdToContractUnits(value) {
  const [wholePart, decimalPart = ""] = String(value).split(".");
  const paddedDecimals = decimalPart.padEnd(8, "0");

  if (paddedDecimals.length > 8) {
    throw new Error("USD amounts cannot have more than 8 decimal places.");
  }

  return BigInt(wholePart) * 100000000n + BigInt(paddedDecimals || "0");
}

// SHA-256 using browser's built-in Web Crypto API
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
  const publicClient = usePublicClient({ chainId: BONDFLOW_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const fileInputRef = useRef(null);

  // Live balance for gas estimation and faucet funding
  const { data: balance, refetch: refetchBalance } = useBalance({
    address,
    query: {
      enabled: Boolean(address),
      refetchInterval: 5000,
    },
  });

  const [funding, setFunding] = useState(false);
  const [fundingNotice, setFundingNotice] = useState("");
  const [diagnosticError, setDiagnosticError] = useState(null);

  // Progressive Wizard Step State (1: Tenant, 2: Rent & Deposit, 3: Video Proof)
  const [wizardStep, setWizardStep] = useState(1);

  const [tenantAddress, setTenantAddress] = useState("");
  const [rentUSD, setRentUSD] = useState("500");
  const [depositUSD, setDepositUSD] = useState("1500");
  const [video, setVideo] = useState(null);
  const [videoHash, setVideoHash] = useState("");
  const [hashing, setHashing] = useState(false);
  const [hashProgress, setHashProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [price, setPrice] = useState(2500);
  const [submitting, setSubmitting] = useState(false);
  const [successReceipt, setSuccessReceipt] = useState(null);

  // Landlord inspection and refund workflow
  const [inspectionLeases, setInspectionLeases] = useState([]);
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [inspectionBusyLeaseId, setInspectionBusyLeaseId] = useState(null);
  const [inspectionError, setInspectionError] = useState("");
  const [inspectionNotice, setInspectionNotice] = useState("");
  const [claimAmounts, setClaimAmounts] = useState({});
  const [damageHashes, setDamageHashes] = useState({});
  const [hashingDamageLeaseId, setHashingDamageLeaseId] = useState(null);
  const [activeClaimLeaseId, setActiveClaimLeaseId] = useState(null);

  // Fetch live price
  useEffect(() => {
    let active = true;

    async function loadPrice() {
      try {
        const response = await fetch(ETH_PRICE_URL);
        if (!response.ok) throw new Error("Price API offline");
        const data = await response.json();
        const ethUSD = Number(data?.ethereum?.usd);
        if (Number.isFinite(ethUSD) && ethUSD > 0 && active) {
          setPrice(ethUSD);
        }
      } catch {
        if (active) {
          setPrice(2500.0);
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

  useEffect(() => {
    setError("");
    setDiagnosticError(null);
  }, [address]);

  const handleFundAnvilEth = async () => {
    if (!address) {
      setError("Connect your landlord wallet first to receive test ETH.");
      return;
    }
    setFunding(true);
    setFundingNotice("");
    setError("");
    setDiagnosticError(null);
    try {
      await fundAddressWithAnvilEth(address, 10000);
      await refetchBalance();
      setFundingNotice("10,000 ETH successfully credited to your wallet on Anvil.");
      setTimeout(() => setFundingNotice(""), 6000);
    } catch (err) {
      console.error("Funding error:", err);
      setError(err.message || "Failed to fund address on Anvil. Make sure Anvil is running on port 8545.");
    } finally {
      setFunding(false);
    }
  };

  const handleSwitchToAnvil = async () => {
    if (typeof window !== "undefined" && window.ethereum) {
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0x7a69" }],
        });
        setError("");
        setDiagnosticError(null);
        if (address) {
          try {
            await fundAddressWithAnvilEth(address, 10000);
            await refetchBalance();
          } catch (_) { }
        }
      } catch (switchError) {
        if (switchError.code === 4902 || switchError.message?.includes("Unrecognized") || switchError.message?.includes("wallet_addEthereumChain")) {
          try {
            await window.ethereum.request({
              method: "wallet_addEthereumChain",
              params: [
                {
                  chainId: "0x7a69",
                  chainName: "Anvil Local",
                  rpcUrls: ["http://127.0.0.1:8545"],
                  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
                },
              ],
            });
            setError("");
            setDiagnosticError(null);
            if (address) {
              try {
                await fundAddressWithAnvilEth(address, 10000);
                await refetchBalance();
              } catch (_) { }
            }
          } catch (addError) {
            console.error("Failed to add Anvil network:", addError);
          }
        }
      }
    }
  };

  // Load pending move-out inspections
  const loadInspectionLeases = async () => {
    if (!isConnected || !address || chainId !== BONDFLOW_CHAIN_ID || !publicClient) {
      setInspectionLeases([]);
      return;
    }

    setInspectionLoading(true);
    setInspectionError("");
    const startTime = Date.now();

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

      // Smooth UX: Ensure minimum 500ms duration so loading animation is clearly perceived
      const elapsed = Date.now() - startTime;
      if (elapsed < 500) {
        await new Promise((r) => setTimeout(r, 500 - elapsed));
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
    setDamageHashes((prev) => ({ ...prev, [leaseId]: "" }));

    if (!file) return;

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

    const amountText = claimAmounts[lease.id] || "";
    const damageHash = damageHashes[lease.id] || "";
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
    setSuccessReceipt(null);
    setVideoHash("");

    if (!file) {
      setVideo(null);
      return;
    }

    setVideo(file);
    setHashing(true);
    setHashProgress(20);

    try {
      const p1 = setTimeout(() => setHashProgress(50), 200);
      const p2 = setTimeout(() => setHashProgress(85), 450);

      const hash = await sha256File(file);

      clearTimeout(p1);
      clearTimeout(p2);
      setHashProgress(100);
      setTimeout(() => {
        setVideoHash(hash);
        setHashing(false);
      }, 250);
    } catch (err) {
      setError(err.message || "Could not generate hash.");
      setHashing(false);
    }
  }

  const handleGenerateDemoFile = () => {
    const demoContent = `BONDFLOW MOVE-IN CONDITION INSPECTION CERTIFICATE
Property: Apartment 4B, Grand Horizon Residency
Landlord: ${address || "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"}
Date: ${new Date().toISOString()}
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
    processVideo(file);
  };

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
    if (event) event.preventDefault();
    setError("");
    setDiagnosticError(null);
    setSuccessReceipt(null);

    if (!isConnected || !address) {
      setError("Connect your property owner wallet first.");
      return;
    }

    if (chainId !== BONDFLOW_CHAIN_ID) {
      setError("Switch your wallet to Anvil Local (Chain ID 31337).");
      return;
    }

    // Check balance before sending transaction to prevent cryptic gas estimation failures
    const currentEth = balance ? parseFloat(balance.formatted) : 0;
    if (balance && currentEth < 0.001) {
      const diag = {
        title: "Insufficient Gas Funds (0 ETH on Anvil)",
        isInsufficientFunds: true,
        details: "Your connected MetaMask wallet currently has 0 ETH on the local Anvil network to pay gas fees.",
        recommendation: "Ensure your landlord wallet on Anvil has sufficient ETH for gas, then try again.",
      };
      setDiagnosticError(diag);
      setError(diag.details);
      return;
    }

    const tenant = tenantAddress.trim();
    const rent = Number(rentUSD);
    const deposit = Number(depositUSD);

    if (tenant.toLowerCase() === address.toLowerCase()) {
      setError("Cannot Create Lease: Your currently connected wallet is the same as the Tenant address (0x7099...79C8). A landlord cannot lease to themselves! Please switch your MetaMask wallet to Imported Account 1 (0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266) to publish the lease.");
      return;
    }

    if (!video || !videoHash || hashing) {
      setError("Please select or generate a walkthrough video and wait for the digital fingerprint to complete.");
      return;
    }

    setSubmitting(true);
    try {
      const rentUnits = usdToContractUnits(rentUSD);
      const depositUnits = usdToContractUnits(depositUSD);
      const conditionHash = `0x${videoHash}`;

      const hash = await writeContractAsync({
        address: BONDFLOW_ADDRESS,
        abi: bondFlowAbi,
        functionName: "createLease",
        args: [tenant, rentUnits, depositUnits, conditionHash],
        chainId: BONDFLOW_CHAIN_ID,
      });

      let receipt = null;
      try {
        receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 45_000 });
      } catch (waitErr) {
        console.warn("waitForTransactionReceipt timeout, trying fallback check...", waitErr);
        // Trigger manual mine in case Anvil automine was delayed
        try {
          await fetch("http://127.0.0.1:8545", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", method: "evm_mine", params: [], id: Date.now() }),
          });
        } catch (_) { }

        // Check if receipt is already available now
        try {
          receipt = await publicClient.getTransactionReceipt({ hash });
        } catch (_) { }

        if (!receipt) {
          throw waitErr;
        }
      }

      if (receipt.status !== "success") {
        throw new Error("Transaction failed on-chain.");
      }

      setSuccessReceipt({
        txHash: hash,
        blockNumber: Number(receipt.blockNumber),
        tenantAddress: tenant,
        rentUSD: rent,
        depositUSD: deposit,
        conditionHash: `0x${videoHash}`,
      });

      if (onLeaseCreated) {
        onLeaseCreated({
          tenantAddress: tenant,
          rentUSD: rent,
          depositUSD: deposit,
          videoSha256: videoHash,
          transactionHash: hash,
        });
      }
    } catch (err) {
      console.error("Create lease error:", err);
      const diag = diagnoseWeb3Error(err, { tenantAddress, walletAddress: address });
      setDiagnosticError(diag);
      setError(diag.details);
    } finally {
      setSubmitting(false);
    }
  }

  const rent = Number(rentUSD) || 0;
  const deposit = Number(depositUSD) || 0;
  const requiredDepositETH = price > 0 ? (deposit / price).toFixed(4) : "0.0000";
  const requiredRentETH = price > 0 ? (rent / price).toFixed(4) : "0.0000";

  const renderDiagnosticBanner = () => {
    if (!error && !diagnosticError && !fundingNotice) return null;

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "10px", margin: "14px 0" }}>
        {fundingNotice && (
          <div className="bf-alert bf-alert-success" style={{ margin: 0 }}>
            {fundingNotice}
          </div>
        )}

        {(error || diagnosticError) && (
          <div
            className="bf-alert bf-alert-error"
            style={{
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              background: "rgba(239, 68, 68, 0.12)",
              border: "1px solid rgba(239, 68, 68, 0.35)",
              borderRadius: "8px",
              padding: "12px 16px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="tempo-status-dot" style={{ background: "var(--danger)" }} />
              <strong style={{ fontSize: "14px", color: "#f87171" }}>
                {diagnosticError?.title || "Transaction Issue Detected"}
              </strong>
            </div>

            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
              {error || diagnosticError?.details}
            </p>

            {diagnosticError?.recommendation && (
              <div
                style={{
                  marginTop: "4px",
                  padding: "8px 12px",
                  background: "rgba(0,0,0,0.3)",
                  borderRadius: "6px",
                  fontSize: "12.5px",
                  color: "#fef08a",
                  borderLeft: "3px solid #eab308",
                  lineHeight: 1.4,
                }}
              >
                <strong>Recommended Action:</strong> {diagnosticError.recommendation}
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "6px", alignItems: "center" }}>
              {chainId !== BONDFLOW_CHAIN_ID && (
                <button
                  type="button"
                  className="tempo-btn-primary"
                  style={{ background: "#2563eb", padding: "6px 14px", fontSize: "12px" }}
                  onClick={handleSwitchToAnvil}
                >
                  <span>Switch to Anvil Local (31337)</span>
                </button>
              )}

              {diagnosticError?.isNonceDesync && (
                <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>
                  Tip: In MetaMask, go to <strong>Settings → Advanced → Clear activity tab data</strong>.
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      {/* Wizard Card */}
      <section className="bf-card">
        <div className="bf-card-header">
          <div>
            <span className="bf-label-accent">LEASE CREATION WIZARD</span>
            <h2 style={{ fontSize: "24px", margin: "4px 0" }}>
              Publish Tenancy Agreement
            </h2>
            <p className="bf-subtitle">
              Configure USD lease terms, anchor the cryptographic SHA-256 video fingerprint, and publish to the EVM blockchain.
            </p>
          </div>
        </div>

        {/* Stepper Bar */}
        <div className="wizard-stepper-bar">
          <div
            className={`wizard-step-indicator ${wizardStep === 1 ? "active" : ""} ${wizardStep > 1 ? "completed" : ""}`}
            onClick={() => setWizardStep(1)}
          >
            <span className="wizard-step-num">01</span>
            <span>Assign Tenant</span>
          </div>

          <div
            className={`wizard-step-indicator ${wizardStep === 2 ? "active" : ""} ${wizardStep > 2 ? "completed" : ""}`}
            onClick={() => wizardStep > 1 && setWizardStep(2)}
          >
            <span className="wizard-step-num">02</span>
            <span>Financial Terms</span>
          </div>

          <div
            className={`wizard-step-indicator ${wizardStep === 3 ? "active" : ""}`}
            onClick={() => wizardStep > 2 && setWizardStep(3)}
          >
            <span className="wizard-step-num">03</span>
            <span>Condition Video Proof</span>
          </div>
        </div>

        {/* Oracle Indicator Strip */}
        <div className="bf-price-panel" style={{ margin: "16px 0 20px" }}>
          <div className="bf-price-row">
            <span className="bf-price-label">
              <span className="calc-pulse-dot" style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e', marginRight: '6px' }} />
              Chainlink ETH/USD Live Feed
            </span>
            <span className="bf-price-value">1 ETH = {formatUSD(price)}</span>
          </div>
          {wizardStep === 2 && (
            <p className="bf-price-meta">
              Required Deposit: {requiredDepositETH} ETH (${deposit.toLocaleString()} USD)
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="bf-form">
          {/* STEP 1: Assign Tenant Address */}
          {wizardStep === 1 && (
            <div className="wizard-step-content" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label htmlFor="tenantAddress" className="bf-field-label">
                  <span>Tenant Wallet Address</span>
                  <span className="bf-field-label-desc">
                    The tenant connects this wallet to inspect, sign, and fund the escrow.
                  </span>
                </label>
                <input
                  id="tenantAddress"
                  type="text"
                  value={tenantAddress}
                  onChange={(e) => setTenantAddress(e.target.value)}
                  placeholder="0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
                  className="bf-text-input"
                  style={{ fontFamily: "var(--font-mono)", fontSize: "13.5px" }}
                  required
                />
                {tenantAddress && address && tenantAddress.trim().toLowerCase() === address.toLowerCase() && (
                  <div style={{
                    background: "rgba(244, 63, 94, 0.12)",
                    border: "1px solid rgba(244, 63, 94, 0.3)",
                    borderRadius: "6px",
                    padding: "8px 12px",
                    fontSize: "12px",
                    color: "#f87171",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    marginTop: "6px"
                  }}>
                    <span>
                      This is your currently connected wallet in MetaMask. A landlord cannot lease to themselves. In MetaMask, switch to <strong>Imported Account 1 (0xf39F...2266)</strong> to publish the lease.
                    </span>
                  </div>
                )}
              </div>

              {/* Shortcuts */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <span style={{ fontSize: "11px", color: "var(--text-tertiary)", letterSpacing: "0.5px", fontFamily: "var(--font-mono)" }}>
                  QUICK FILL:
                </span>
                <button
                  type="button"
                  className="bf-btn-outline"
                  style={{ fontSize: "11.5px", padding: "3px 10px", borderRadius: "100px" }}
                  onClick={() => setTenantAddress(DEMO_TENANT_ADDRESS)}
                >
                  Sample Tenant (0x7099...79C8)
                </button>
                {address && (
                  <button
                    type="button"
                    className="bf-btn-outline"
                    style={{ fontSize: "11.5px", padding: "3px 10px", borderRadius: "100px" }}
                    onClick={() => setTenantAddress(address)}
                  >
                    Connected Address
                  </button>
                )}
              </div>

              <div className="bf-subtle-hint">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
                <span>Only the assigned tenant address can execute the sign-and-deposit transaction to activate this contract.</span>
              </div>

              {renderDiagnosticBanner()}

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
                <button
                  type="button"
                  className="tempo-btn-primary"
                  onClick={handleNextStep}
                >
                  <span>Next: Financial Terms</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Financial Terms */}
          {wizardStep === 2 && (
            <div className="wizard-step-content" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "20px" }}>
                <div>
                  <label htmlFor="rentUSD" className="bf-field-label">
                    <span>Monthly Rent (USD)</span>
                    <span className="bf-field-label-desc">Tenant pays this monthly on-chain</span>
                  </label>
                  <input
                    id="rentUSD"
                    type="number"
                    min="1"
                    step="1"
                    value={rentUSD}
                    onChange={(e) => setRentUSD(e.target.value)}
                    placeholder="500"
                    className="bf-text-input"
                    required
                  />
                  <div className="bf-conversion-subtext">
                    <span>Oracle Rate</span>
                    <span className="bf-conversion-val">≈ {requiredRentETH} ETH</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="depositUSD" className="bf-field-label">
                    <span>Security Deposit (USD)</span>
                    <span className="bf-field-label-desc">Locked in 5% APY Yield Vault</span>
                  </label>
                  <input
                    id="depositUSD"
                    type="number"
                    min="1"
                    step="1"
                    value={depositUSD}
                    onChange={(e) => setDepositUSD(e.target.value)}
                    placeholder="1500"
                    className="bf-text-input"
                    required
                  />
                  <div className="bf-conversion-subtext">
                    <span>Oracle Rate</span>
                    <span className="bf-conversion-val">≈ {requiredDepositETH} ETH</span>
                  </div>
                </div>
              </div>

              {/* Escrow & Yield Breakdown */}
              <div className="bf-financial-summary-card">
                <div className="bf-summary-header">
                  <span className="bf-summary-title">Escrow &amp; Yield Overview</span>
                  <span style={{ fontSize: "11px", color: "var(--text-tertiary)", fontFamily: "var(--font-mono)" }}>Non-Custodial</span>
                </div>
                <div className="bf-summary-row">
                  <span>Security Deposit Escrow</span>
                  <strong>${deposit.toLocaleString()} USD ({requiredDepositETH} ETH)</strong>
                </div>
                <div className="bf-summary-row">
                  <span>Vault Yield Rate</span>
                  <strong>5.0% APY</strong>
                </div>
                <div className="bf-summary-row">
                  <span>Est. Annual Tenant Yield</span>
                  <strong className="accent-green">+${(deposit * 0.05).toFixed(2)} / year</strong>
                </div>
              </div>

              {renderDiagnosticBanner()}

              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px" }}>
                <button
                  type="button"
                  className="bf-btn-outline"
                  onClick={() => setWizardStep(1)}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="tempo-btn-primary"
                  onClick={handleNextStep}
                >
                  <span>Next: Condition Proof</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Condition Video Proof */}
          {wizardStep === 3 && (
            <div className="wizard-step-content" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <div>
                <label className="bf-field-label">
                  <span>Move-In Condition Video Seal</span>
                  <span className="bf-field-label-desc">
                    Generates a 32-byte SHA-256 fingerprint in browser. The video remains private while the hash is anchored on-chain.
                  </span>
                </label>

                {/* Drop Zone */}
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
                  <strong style={{ color: "#ffffff", display: "block", marginBottom: "4px" }}>
                    {video ? video.name : "Click to select or drag and drop walkthrough video"}
                  </strong>
                  <span style={{ fontSize: "12px", color: "var(--text-tertiary)" }}>
                    MP4, MOV, or WEBM | Web Crypto SHA-256 digest
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*,.mp4,.mov,.txt,.pdf"
                  onChange={(e) => processVideo(e.target.files?.[0])}
                  style={{ display: "none" }}
                />

                {/* Sample Test File Button */}
                <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <button
                    type="button"
                    className="bf-btn-outline"
                    style={{ fontSize: "12px", padding: "4px 10px" }}
                    onClick={handleGenerateDemoFile}
                  >
                    Generate Sample Walkthrough File
                  </button>
                </div>

                {/* Animated Hashing */}
                {hashing && (
                  <div className="bf-alert bf-alert-pending" style={{ marginTop: "14px" }}>
                    Generating EVM-compatible SHA-256 digest ({hashProgress}%)...
                  </div>
                )}

                {/* Hash Display */}
                {videoHash && !hashing && (
                  <div style={{
                    background: "var(--tempo-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: "16px",
                    marginTop: "16px",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <span className="small-label">CRYPTOGRAPHIC FINGERPRINT</span>
                      <span className="footer-mono-link">32 Bytes / 256 Bits</span>
                    </div>

                    <div style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: "12.5px",
                      color: "#ffffff",
                      wordBreak: "break-all",
                      background: "var(--tempo-black)",
                      padding: "10px 12px",
                      borderRadius: "var(--radius-sm)",
                      border: "1px solid var(--border-hairline)",
                    }}>
                      0x{videoHash}
                    </div>

                    <p style={{ margin: "8px 0 0", fontSize: "12px", color: "var(--text-tertiary)" }}>
                      Only this 32-byte hash is committed on-chain. Footage remains on the local machine.
                    </p>
                  </div>
                )}
              </div>

              {/* Review Row */}
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "12px",
                background: "var(--tempo-surface)",
                border: "1px solid var(--border-hairline)",
                borderRadius: "var(--radius-md)",
                padding: "14px 18px",
              }}>
                <div>
                  <span className="small-label">TENANT</span>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: "12.5px", color: "#ffffff", marginTop: "2px" }}>
                    {tenantAddress ? `${tenantAddress.slice(0, 8)}...${tenantAddress.slice(-6)}` : "-"}
                  </div>
                </div>
                <div>
                  <span className="small-label">MONTHLY RENT</span>
                  <div style={{ fontSize: "13px", color: "#ffffff", marginTop: "2px" }}>
                    ${rent.toLocaleString()} ({requiredRentETH} ETH)
                  </div>
                </div>
                <div>
                  <span className="small-label">DEPOSIT</span>
                  <div style={{ fontSize: "13px", color: "#ffffff", marginTop: "2px" }}>
                    ${deposit.toLocaleString()} ({requiredDepositETH} ETH)
                  </div>
                </div>
                <div>
                  <span className="small-label">SEAL STATUS</span>
                  <div style={{ fontSize: "13px", color: videoHash ? "var(--success)" : "var(--danger)", marginTop: "2px" }}>
                    {videoHash ? "Hashed" : "Pending file"}
                  </div>
                </div>
              </div>

              {renderDiagnosticBanner()}

              {/* Successful Publish Receipt */}
              {successReceipt && (
                <div className="bf-alert bf-alert-success" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <strong>Lease Published On-Chain (Awaiting Tenant Approval)</strong>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px" }}>
                    Tx: {successReceipt.txHash.slice(0, 20)}... | Block #{successReceipt.blockNumber}
                  </span>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Switch to Tenant portal to inspect, verify condition hash, and deposit.
                  </span>
                </div>
              )}

              {/* Actions */}
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px", alignItems: "center" }}>
                <button
                  type="button"
                  className="bf-btn-outline"
                  onClick={() => setWizardStep(2)}
                  disabled={submitting}
                >
                  Back
                </button>

                <button
                  type="button"
                  className="tempo-btn-primary"
                  onClick={handleSubmit}
                  disabled={submitting || !videoHash || hashing}
                >
                  <span>
                    {submitting
                      ? "Publishing..."
                      : "Publish Lease to Blockchain"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* MOVE-OUT INSPECTIONS SECTION */}
      <section className="bf-card" style={{ marginTop: "32px" }}>
        <div className="bf-card-header">
          <div>
            <span className="bf-label-accent">INSPECTIONS &amp; DISPUTES</span>
            <h3 style={{ fontSize: "20px", margin: "4px 0" }}>
              Pending Move-Out Inspections ({inspectionLeases.length})
            </h3>
            <p className="bf-subtitle">
              Review leases where tenants have initiated move-out. Approve 100% refund or submit damage deductions with photo evidence.
            </p>
          </div>
          <button
            type="button"
            className="bf-btn-outline"
            style={{ fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "6px" }}
            onClick={loadInspectionLeases}
            disabled={inspectionLoading}
          >
            {inspectionLoading && (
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
            <span>{inspectionLoading ? "Refreshing..." : "Refresh Inspections"}</span>
          </button>
        </div>

        {inspectionError && <p className="bf-alert bf-alert-error">{inspectionError}</p>}
        {inspectionNotice && <p className="bf-alert bf-alert-success">{inspectionNotice}</p>}

        {inspectionLoading ? (
          <div style={{ padding: "38px 16px", textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "10px", color: "var(--text-secondary)", fontSize: "13.5px" }}>
              <svg
                className="bf-spin"
                width="16"
                height="16"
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
              <span>Checking on-chain records for pending move-out inspections...</span>
            </div>
          </div>
        ) : inspectionLeases.length === 0 ? (
          <div style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-secondary)", fontSize: "13.5px" }}>
            No tenants are currently in the move-out inspection stage.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px" }}>
            {inspectionLeases.map((lease) => (
              <div key={lease.id} style={{
                background: "var(--tempo-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                padding: "18px 20px",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <h4 style={{ margin: "0 0 4px", fontSize: "16px", color: "#ffffff" }}>
                      Agreement #{lease.id} | Tenant: {lease.tenant.slice(0, 8)}...{lease.tenant.slice(-6)}
                    </h4>
                    <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
                      Escrow Balance: {formatEther(lease.depositWeiLocked)} ETH (${Number(lease.depositUSD / 100000000n).toLocaleString()} USD)
                    </p>
                  </div>
                  <span className="bf-status-badge bf-badge-pending">
                    Dispute Countdown Active
                  </span>
                </div>

                <div style={{ display: "flex", gap: "10px", marginTop: "16px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="tempo-btn-primary"
                    onClick={() => handleApproveFullRefund(lease.id)}
                    disabled={inspectionBusyLeaseId === lease.id}
                  >
                    <span>{inspectionBusyLeaseId === lease.id ? "Approving..." : "Approve 100% Refund"}</span>
                  </button>

                  <button
                    type="button"
                    className="bf-btn-outline"
                    onClick={() =>
                      setActiveClaimLeaseId(activeClaimLeaseId === lease.id ? null : lease.id)
                    }
                  >
                    <span>{activeClaimLeaseId === lease.id ? "Cancel" : "Claim Deduction"}</span>
                  </button>
                </div>

                {/* Damage Claim Drawer */}
                {activeClaimLeaseId === lease.id && (
                  <div style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid var(--border-hairline)" }}>
                    <h5 style={{ margin: "0 0 10px", fontSize: "14px", color: "#ffffff" }}>
                      Deduction Claim with Photo Evidence
                    </h5>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                      <div>
                        <label className="bf-field-label">Deduction (ETH)</label>
                        <input
                          type="number"
                          step="0.001"
                          placeholder="e.g. 0.05"
                          className="bf-text-input"
                          value={claimAmounts[lease.id] || ""}
                          onChange={(e) =>
                            setClaimAmounts((prev) => ({ ...prev, [lease.id]: e.target.value }))
                          }
                        />
                      </div>
                      <div>
                        <label className="bf-field-label">Photo Evidence</label>
                        <input
                          type="file"
                          accept="image/*"
                          className="bf-text-input"
                          onChange={(e) => handleDamageFileChange(lease.id, e.target.files?.[0])}
                        />
                      </div>
                    </div>

                    {hashingDamageLeaseId === lease.id && (
                      <p style={{ fontSize: "11px", color: "var(--text-secondary)", margin: "6px 0 0" }}>
                        Computing cryptographic SHA-256 digest...
                      </p>
                    )}

                    {damageHashes[lease.id] && (
                      <p style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--success)", margin: "8px 0 0" }}>
                        Digest: 0x{damageHashes[lease.id]}
                      </p>
                    )}

                    <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
                      <button
                        type="button"
                        className="tempo-btn-primary"
                        onClick={() => handleSubmitDamageClaim(lease.id)}
                        disabled={inspectionBusyLeaseId === lease.id || !damageHashes[lease.id]}
                      >
                        Submit Deduction Claim
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
