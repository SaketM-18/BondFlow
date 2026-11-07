/**
 * Anvil Local Faucet and Web3 Error Diagnostic Utility
 * Allows 1-click funding of any connected MetaMask address on Anvil Local (Chain ID 31337)
 * and parses cryptic JSON-RPC errors into actionable troubleshooting advice.
 */

export const ANVIL_RPC_URL = 'http://127.0.0.1:8545';

// Pre-configured Anvil dev keys for convenience
export const ANVIL_DEV_ACCOUNTS = {
  landlord: {
    role: 'Landlord (Property Owner / Protocol Deployer)',
    address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
    privateKey: '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  },
  tenant: {
    role: 'Tenant (Renter / Escrow Depositor)',
    address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    privateKey: '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  },
};

/**
 * Funds any target Ethereum address with ETH on a local Anvil node using anvil_setBalance.
 * @param {string} targetAddress - 0x-prefixed address to fund
 * @param {number} amountEth - Amount of ETH to set (default 10000 ETH)
 */
export async function fundAddressWithAnvilEth(targetAddress, amountEth = 10000) {
  if (!targetAddress || !/^0x[a-fA-F0-9]{40}$/.test(targetAddress.trim())) {
    throw new Error('Invalid Ethereum address for funding.');
  }

  const cleanAddr = targetAddress.trim();
  // 10,000 ETH = 10,000 * 10^18 wei = 0x21e19e0c9bab2400000
  const weiBigInt = BigInt(amountEth) * 1000000000000000000n;
  const hexWei = `0x${weiBigInt.toString(16)}`;

  // 1. First attempt: Direct HTTP RPC to Anvil (fast, bypasses extension popups & CORS allowed)
  try {
    const response = await fetch(ANVIL_RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'anvil_setBalance',
        params: [cleanAddr, hexWei],
        id: Date.now(),
      }),
    });

    if (response.ok) {
      const data = await response.json();
      if (!data.error) {
        return { success: true, method: 'http_rpc', balanceEth: amountEth };
      }
    }
  } catch (httpErr) {
    console.warn('Direct HTTP fetch to Anvil RPC failed, trying provider:', httpErr);
  }

  // 2. Second attempt: Direct provider request via window.ethereum
  if (typeof window !== 'undefined' && window.ethereum) {
    try {
      await window.ethereum.request({
        method: 'anvil_setBalance',
        params: [cleanAddr, hexWei],
      });
      return { success: true, method: 'window_ethereum', balanceEth: amountEth };
    } catch (provErr) {
      console.error('window.ethereum anvil_setBalance failed:', provErr);
      throw new Error(
        'Could not fund wallet on Anvil. Make sure Anvil is running on http://127.0.0.1:8545.'
      );
    }
  }

  throw new Error('Anvil node is unreachable on http://127.0.0.1:8545.');
}

/**
 * Diagnostic parser for Web3 / MetaMask errors, especially Internal JSON-RPC errors.
 * Returns human-readable diagnostic messages and fix recommendations.
 */
export function diagnoseWeb3Error(err, context = {}) {
  if (!err) return { title: 'Unknown Error', details: 'An unexpected error occurred.' };

  const message = String(err.message || '');
  const shortMessage = String(err.shortMessage || '');
  const raw = `${message} ${shortMessage}`.toLowerCase();

  // 1. Nonce desynchronization or stuck transaction queue (The most common Anvil restart / timeout issue)
  if (
    raw.includes('nonce') ||
    raw.includes('nonce too high') ||
    raw.includes('nonce too low') ||
    raw.includes('timed out') ||
    raw.includes('timeout') ||
    raw.includes('exceeded the timeout') ||
    (raw.includes('internal json-rpc error') && !raw.includes('insufficient funds'))
  ) {
    const isTimeout = raw.includes('timed out') || raw.includes('timeout');
    return {
      title: isTimeout
        ? 'MetaMask Stuck Transaction / Nonce Desync'
        : 'MetaMask Nonce / Chain Desync (JSON-RPC Error)',
      isNonceDesync: true,
      isTimeout,
      details: isTimeout
        ? 'Your transaction was submitted to Anvil, but MetaMask is stuck waiting for confirmation because of an out-of-sync nonce or a queued pending transaction.'
        : 'Anvil was restarted or wiped, resetting the block number and nonces to 0, but MetaMask still has old cached transaction nonces.',
      recommendation:
        'In MetaMask: Click Menu / Account Avatar → Settings → Advanced → Click "Clear activity tab data" (or "Reset Account"). Then try publishing the lease again.',
    };
  }

  // 2. Insufficient funds / gas
  if (
    raw.includes('insufficient funds') ||
    raw.includes('exceeds balance') ||
    raw.includes('gas * price + value')
  ) {
    return {
      title: 'Insufficient Gas Funds',
      isInsufficientFunds: true,
      details: 'Your MetaMask account has 0 ETH on the local Anvil network and cannot pay gas.',
      recommendation:
        'Ensure your connected wallet has sufficient ETH balance on the local network for transaction gas.',
    };
  }

  // 3. Smart contract revert: Landlord == Tenant
  if (
    raw.includes('zeroaddressprovided') ||
    (context.tenantAddress &&
      context.walletAddress &&
      context.tenantAddress.toLowerCase() === context.walletAddress.toLowerCase())
  ) {
    return {
      title: 'Contract Reverted: Invalid Tenant',
      details:
        'The BondFlow smart contract strictly forbids a landlord from creating a lease with themselves (msg.sender == tenant).',
      recommendation:
        'In Step 1, assign a different address for the tenant (e.g. sample tenant 0x7099...79C8).',
    };
  }

  // 4. Connection refused
  if (
    raw.includes('failed to fetch') ||
    raw.includes('network request failed') ||
    raw.includes('connection refused')
  ) {
    return {
      title: 'Anvil Node Unreachable',
      details: 'Cannot reach the local blockchain RPC on http://127.0.0.1:8545.',
      recommendation:
        'Run "run-local.bat" in the project folder to launch Anvil and deploy the smart contracts.',
    };
  }

  // 5. Fallback
  return {
    title: 'Transaction Error',
    details: err.shortMessage || err.message || 'The transaction could not be completed.',
    recommendation:
      'Ensure Anvil is running on port 8545 and your wallet is switched to Anvil Local (Chain 31337).',
  };
}

