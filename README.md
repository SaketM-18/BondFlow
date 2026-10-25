# BondFlow

BondFlow is a blockchain-based rental escrow application designed to support rental agreements, security deposits, lease settlement, and tenant reputation.

## Frontend

The frontend is built with:
- React
- Vite
- Tailwind CSS
- Wagmi
- RainbowKit
- Viem

## Getting Started

### Prerequisites

- Node.js and npm
- MetaMask or another supported Web3 wallet

### Installation

Install project dependencies:

```bash
npm install
```

Create a `.env` file in the project root and configure your WalletConnect project ID:

```env
VITE_WALLETCONNECT_PROJECT_ID=your_project_id
```

Replace the placeholder with your own project ID.

### Run the development server

```bash
npm run dev
```

### Build for production

```bash
npm run build
```

## Current Scope

The frontend includes wallet connectivity, balance display, network selection, navigation, and initial Landlord, Tenant, and Reputation views.

Smart-contract integration and associated on-chain functionality depend on the team's contract implementation.