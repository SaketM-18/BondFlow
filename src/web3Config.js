import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { defineChain, http } from 'viem';
import { sepolia } from 'wagmi/chains';

export const anvil = defineChain({
  id: 31337,
  name: 'Anvil Local',
  nativeCurrency: {
    name: 'Ether',
    symbol: 'ETH',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ['http://127.0.0.1:8545'],
    },
  },
});

export const config = getDefaultConfig({
  appName: 'BondFlow',
  projectId: 'c4f79cc821944d9680842e34466bfbd',
  chains: [sepolia, anvil],
  transports: {
    [sepolia.id]: http(),
    [anvil.id]: http('http://127.0.0.1:8545'),
  },
  ssr: false,
});
