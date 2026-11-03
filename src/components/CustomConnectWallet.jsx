import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useConnect } from 'wagmi';

export default function CustomConnectWallet({ label = 'Connect Wallet' }) {
  const { connect, connectors } = useConnect();

  return (
    <ConnectButton.Custom>
      {({
        account,
        chain,
        openAccountModal,
        openChainModal,
        openConnectModal,
        mounted,
      }) => {
        const ready = mounted;
        const connected = ready && account && chain;

        const handleConnectClick = async () => {
          if (typeof window !== 'undefined' && window.ethereum) {
            try {
              // Direct EVM request triggers MetaMask popup immediately with user gesture
              await window.ethereum.request({ method: 'eth_requestAccounts' });
              const directConnector =
                connectors.find((c) => c.id === 'io.metamask' || c.id === 'metaMask') ||
                connectors.find((c) => c.id === 'injected') ||
                connectors[0];

              if (directConnector) {
                connect({ connector: directConnector });
                return;
              }
            } catch (err) {
              console.warn('Direct connect fallback to modal:', err);
            }
          }
          openConnectModal();
        };

        return (
          <div
            {...(!ready && {
              'aria-hidden': true,
              style: {
                opacity: 0,
                pointerEvents: 'none',
                userSelect: 'none',
              },
            })}
          >
            {(() => {
              if (!connected) {
                return (
                  <button
                    onClick={handleConnectClick}
                    type="button"
                    className="tempo-connect-btn-custom"
                  >
                    {label}
                  </button>
                );
              }

              if (chain.unsupported) {
                return (
                  <button
                    onClick={openChainModal}
                    type="button"
                    className="tempo-connect-btn-custom tempo-connect-btn-unsupported"
                  >
                    Switch Network
                  </button>
                );
              }

              return (
                <button
                  onClick={openAccountModal}
                  type="button"
                  className="tempo-connect-btn-custom tempo-connect-btn-connected"
                  title="Open Wallet Details"
                >
                  <span className="tempo-wallet-indicator-dot" />
                  <span>{account.displayName}</span>
                </button>
              );
            })()}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}
