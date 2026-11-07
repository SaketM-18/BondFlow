import re

with open('src/components/ReputationShowcase.jsx', 'r', encoding='utf-8') as f:
    text = f.read()

# Update imports
text = text.replace("import { useMemo } from 'react';", "import { useMemo, useState } from 'react';")
text = text.replace(
    "import { tenantReputationAbi } from '../tenantReputationAbi';",
    "import { tenantReputationAbi } from '../tenantReputationAbi';\nimport { BOND_YIELD_VAULT_ADDRESS } from '../contracts/bondFlowConfig';"
)

# Add state inside component
state_anchor = "export default function ReputationShowcase({ onBack }) {\n  const { address, isConnected } = useAccount();"
state_replacement = """export default function ReputationShowcase({ onBack }) {
  const { address, isConnected } = useAccount();
  const [showVaultInfo, setShowVaultInfo] = useState(false);
  const [copiedVault, setCopiedVault] = useState(false);

  const handleCopyVault = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(BOND_YIELD_VAULT_ADDRESS);
    setCopiedVault(true);
    setTimeout(() => setCopiedVault(false), 2000);
  };"""
text = text.replace(state_anchor, state_replacement)

# Add Escrow Vault Card right before the metrics grid
card_anchor = "{/* Key metrics grid */}"
vault_card = """{/* ESCROW VAULT TRANSPARENCY CARD (WHERE MONEY IS STORED) */}
          <section className="bf-card" style={{
            background: '#0d1117',
            border: '1px solid #30363d',
            borderRadius: '8px',
            padding: '18px 22px',
            margin: '16px 0',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '24px' }}>🏦</span>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ color: '#58a6ff', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      On-Chain Escrow Vault: BondYieldVault.sol
                    </strong>
                    <span style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600 }}>
                      ● Non-Custodial Storage
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 0', color: '#8b949e', fontSize: '13px' }}>
                    <strong>Where money is stored:</strong> Security deposits are held on-chain by the ERC-4626 smart contract at <code style={{ color: '#f0f6fc' }}>{BOND_YIELD_VAULT_ADDRESS.slice(0, 8)}...{BOND_YIELD_VAULT_ADDRESS.slice(-6)}</code>, earning 5% APY.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="bf-btn-outline"
                  style={{ fontSize: '12px', padding: '6px 12px' }}
                  onClick={handleCopyVault}
                >
                  {copiedVault ? '✓ Copied Address' : 'Copy Vault Address'}
                </button>
                <button
                  type="button"
                  className="tempo-btn-primary"
                  style={{ fontSize: '12px', padding: '6px 14px' }}
                  onClick={() => setShowVaultInfo(!showVaultInfo)}
                >
                  <span>{showVaultInfo ? 'Hide Proof' : 'Show Teacher: Vault Proof'}</span>
                </button>
              </div>
            </div>

            {showVaultInfo && (
              <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #21262d' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                    <span style={{ fontSize: '11px', color: '#8b949e', display: 'block' }}>Contract Address</span>
                    <code style={{ fontSize: '12px', color: '#f0f6fc', fontFamily: 'var(--font-mono)', marginTop: '4px', display: 'block' }}>
                      {BOND_YIELD_VAULT_ADDRESS}
                    </code>
                  </div>
                  <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                    <span style={{ fontSize: '11px', color: '#8b949e', display: 'block' }}>Yield APY</span>
                    <span style={{ fontSize: '13px', color: '#22c55e', fontWeight: 600, marginTop: '4px', display: 'block' }}>
                      5.0% APY Compounding
                    </span>
                  </div>
                  <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                    <span style={{ fontSize: '11px', color: '#8b949e', display: 'block' }}>Custody Status</span>
                    <span style={{ fontSize: '12px', color: '#f0f6fc', marginTop: '4px', display: 'block' }}>
                      Locked On-Chain (Non-Custodial)
                    </span>
                  </div>
                </div>

                <div style={{ background: '#161b22', padding: '10px 12px', borderRadius: '6px', border: '1px solid #21262d' }}>
                  <span style={{ fontSize: '11.5px', color: '#8b949e', display: 'block', marginBottom: '4px' }}>
                    Live Terminal Command to Prove to Teacher:
                  </span>
                  <code style={{ fontSize: '11.5px', color: '#7ee787', fontFamily: 'var(--font-mono)', display: 'block', wordBreak: 'break-all' }}>
                    cast balance {BOND_YIELD_VAULT_ADDRESS} --rpc-url http://127.0.0.1:8545 --ether
                  </code>
                </div>
              </div>
            )}
          </section>

          {/* Key metrics grid */}"""

text = text.replace(card_anchor, vault_card)

with open('src/components/ReputationShowcase.jsx', 'w', encoding='utf-8') as f:
    f.write(text)

print("Updated ReputationShowcase.jsx successfully!")
