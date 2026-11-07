import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as patches

def draw_architecture_diagram():
    fig, ax = plt.subplots(figsize=(10, 6), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 60)
    ax.axis('off')
    
    # Background
    fig.patch.set_facecolor('#F8F9FA')
    ax.set_facecolor('#F8F9FA')
    
    # Title
    ax.text(50, 56, "BondFlow: System Architecture & Data Flow Topology", 
            fontsize=15, fontweight='bold', ha='center', color='#233039')
    
    # Layer 1: Client Layer
    box_client = patches.FancyBboxPatch((4, 38), 26, 14, boxstyle="round,pad=1", 
                                        ec="#233039", fc="#FFFFFF", lw=1.5)
    ax.add_patch(box_client)
    ax.text(17, 49, "CLIENT LAYER (DApp)", fontsize=11, fontweight='bold', ha='center', color='#233039')
    ax.text(17, 45, "React 19 + Vite + Tailwind CSS", fontsize=9, ha='center', color='#555555')
    ax.text(17, 41, "Web Crypto SHA-256 Hasher", fontsize=9, fontweight='bold', ha='center', color='#107C41')
    
    # Web3 Wallet / Provider
    box_wallet = patches.FancyBboxPatch((37, 38), 26, 14, boxstyle="round,pad=1", 
                                        ec="#E3CF9A", fc="#233039", lw=1.5)
    ax.add_patch(box_wallet)
    ax.text(50, 49, "WEB3 PROVIDER", fontsize=11, fontweight='bold', ha='center', color='#FFFFFF')
    ax.text(50, 45, "MetaMask Browser Extension", fontsize=9, ha='center', color='#E3CF9A')
    ax.text(50, 41, "EIP-1193 JSON-RPC Provider", fontsize=9, ha='center', color='#DDDDDD')
    
    # External Oracles
    box_oracle = patches.FancyBboxPatch((70, 38), 26, 14, boxstyle="round,pad=1", 
                                        ec="#375BD2", fc="#FFFFFF", lw=1.5)
    ax.add_patch(box_oracle)
    ax.text(83, 49, "EXTERNAL ORACLES", fontsize=11, fontweight='bold', ha='center', color='#375BD2')
    ax.text(83, 45, "Chainlink ETH/USD Price Feed", fontsize=9, ha='center', color='#333333')
    ax.text(83, 41, "Chainlink Automation Keepers", fontsize=9, fontweight='bold', ha='center', color='#375BD2')
    
    # Layer 2: Smart Contract Protocol (Core Layer)
    box_contracts = patches.FancyBboxPatch((4, 6), 92, 26, boxstyle="round,pad=1", 
                                          ec="#233039", fc="#FFFFFF", lw=1.5)
    ax.add_patch(box_contracts)
    ax.text(50, 28, "ETHEREUM PROTOCOL LAYER (EVM / Solidity 0.8.20)", 
            fontsize=12, fontweight='bold', ha='center', color='#233039')
    
    # Sub-box: BondFlow.sol
    box_bondflow = patches.FancyBboxPatch((7, 10), 27, 15, boxstyle="round,pad=0.8", 
                                          ec="#107C41", fc="#EBF5EE", lw=1.2)
    ax.add_patch(box_bondflow)
    ax.text(20.5, 21.5, "BondFlow.sol", fontsize=11, fontweight='bold', ha='center', color='#107C41')
    ax.text(20.5, 17.5, "• 5-Stage State Machine\n• Non-Reentrant Escrow\n• SHA-256 Hash Anchor", 
            fontsize=8.5, ha='center', color='#333333')
    
    # Sub-box: BondYieldVault.sol
    box_vault = patches.FancyBboxPatch((37.5, 10), 25, 15, boxstyle="round,pad=0.8", 
                                       ec="#D47059", fc="#FDF3F1", lw=1.2)
    ax.add_patch(box_vault)
    ax.text(50, 21.5, "BondYieldVault.sol", fontsize=11, fontweight='bold', ha='center', color='#D47059')
    ax.text(50, 17.5, "• 5.0% APY Interest Vault\n• Demo Yield Boost\n• Inviolable Principal Floor", 
            fontsize=8.5, ha='center', color='#333333')
    
    # Sub-box: TenantReputationNFT.sol
    box_sbt = patches.FancyBboxPatch((65.5, 10), 27, 15, boxstyle="round,pad=0.8", 
                                     ec="#5C2D91", fc="#F6F0FA", lw=1.2)
    ax.add_patch(box_sbt)
    ax.text(79, 21.5, "TenantReputationNFT.sol", fontsize=11, fontweight='bold', ha='center', color='#5C2D91')
    ax.text(79, 17.5, "• ERC-721 Soulbound (SBT)\n• Non-Transferable Hook\n• Dynamic On-Chain SVG", 
            fontsize=8.5, ha='center', color='#333333')
    
    # Connecting Arrows
    # Client <-> Wallet
    ax.annotate('', xy=(37, 45), xytext=(30, 45),
                arrowprops=dict(arrowstyle="<->", color="#233039", lw=1.5))
    
    # Wallet <-> Contracts
    ax.annotate('', xy=(50, 32), xytext=(50, 38),
                arrowprops=dict(arrowstyle="<->", color="#233039", lw=1.5))
    
    # Oracles <-> Contracts
    ax.annotate('', xy=(83, 32), xytext=(83, 38),
                arrowprops=dict(arrowstyle="<->", color="#375BD2", lw=1.5))
    
    plt.tight_layout()
    plt.savefig('figure1_architecture.png', dpi=300, bbox_inches='tight')
    plt.close()
    print("Generated figure1_architecture.png successfully")

if __name__ == '__main__':
    draw_architecture_diagram()
