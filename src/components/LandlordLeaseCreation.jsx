import { useEffect, useRef, useState } from "react";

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

    if (!/^0x[a-fA-F0-9]{40}$/.test(tenantAddress.trim())) {
      setError("Enter a valid 42-character Ethereum wallet address.");
      return;
    }

    const rent = Number(rentUSD);
    const deposit = Number(depositUSD);

    if (!Number.isFinite(rent) || rent <= 0) {
      setError("Monthly rent must be greater than $0.");
      return;
    }

    if (!Number.isFinite(deposit) || deposit < 0) {
      setError("The security deposit cannot be negative.");
      return;
    }

    if (!video || !videoHash || hashing) {
      setError("Select a video and wait for its SHA-256 hash to finish.");
      return;
    }

    const leaseDraft = {
      tenantAddress: tenantAddress.trim(),
      rentUSD: rent,
      depositUSD: deposit,
      videoName: video.name,
      videoSizeBytes: video.size,
      videoSha256: videoHash,
      ethUsdPrice: price,
      rentETH: price ? rent / price : null,
      depositETH: price ? deposit / price : null,
      createdAt: new Date().toISOString(),
    };

    setSubmitting(true);

    try {
      // This creates a frontend draft only. It does not submit a blockchain
      // transaction or create a lease on-chain.
      if (onLeaseCreated) {
        await onLeaseCreated(leaseDraft);
      }

      setSuccess("Lease draft prepared successfully.");
      console.log("BondFlow lease draft:", leaseDraft);
    } catch (err) {
      setError(err.message || "Could not prepare the lease draft.");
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
                min="0"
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
          {submitting ? "Preparing draft…" : "Prepare Lease Draft"}
        </button>

        <p className="text-xs leading-5 text-slate-500">
          Demo status: this form validates the details and prepares a local
          draft. It does not create a lease, upload the video, or send a
          blockchain transaction yet.
        </p>
      </form>
    </section>
  );
}