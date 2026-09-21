'use client';

/**
 * page.tsx — Home page
 *
 * Renders the wallet connect/disconnect button and the subscription form.
 * Supports desktop extension, mobile browser deep-linking, and device-aware UI.
 * Requirements: 9.1, 9.5, 9.6, 10.1 + Issue #3 Mobile Freighter Deep-Link & WalletConnect
 */

import SubscriptionForm from '@/components/SubscriptionForm';
import { useWallet } from '@/hooks/useWallet';

export default function Home() {
  const {
    publicKey,
    isConnecting,
    connectError,
    freighterInstalled,
    isMobile,
    mobileOS,
    connectionMethod,
    connect,
    openFreighterDeepLink,
    downloadUrl,
    disconnect,
  } = useWallet();

  const shortKey = publicKey
    ? `${publicKey.slice(0, 6)}…${publicKey.slice(-4)}`
    : null;

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12 bg-gray-950 text-white">
      {/* Header */}
      <div className="w-full max-w-lg mb-8 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight mb-2">SorobanPay</h1>
        <p className="text-gray-400 text-sm">
          Decentralized recurring payments on Stellar
        </p>
      </div>

      {/* Wallet section */}
      <div className="w-full max-w-lg mb-6">
        {!publicKey ? (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl">
            {/* Mobile Device Guidance */}
            {isMobile ? (
              <div className="mb-5 rounded-xl bg-blue-950/60 border border-blue-800/80 p-4 text-sm text-blue-200">
                <div className="flex items-center space-x-2 font-semibold text-blue-300 mb-1">
                  <span>📱 Mobile Browser Detected</span>
                  {mobileOS && (
                    <span className="text-xs uppercase px-2 py-0.5 rounded bg-blue-900 text-blue-100">
                      {mobileOS}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-300 mb-3">
                  Mobile browsers (Safari/Chrome) do not support extensions. Connect by opening SorobanPay directly inside the Freighter Mobile app or via deep-link.
                </p>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={openFreighterDeepLink}
                    className="underline text-blue-300 hover:text-blue-100 font-medium"
                  >
                    Open in Freighter App ↗
                  </button>
                  <span className="text-gray-500">•</span>
                  <a
                    href={downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-blue-300 hover:text-blue-100 font-medium"
                  >
                    Get Freighter for {mobileOS === 'ios' ? 'iOS' : mobileOS === 'android' ? 'Android' : 'Mobile'} ↗
                  </a>
                </div>
              </div>
            ) : (
              /* Desktop extension missing prompt */
              !freighterInstalled && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg bg-yellow-900/60 border border-yellow-600 p-3 text-sm text-yellow-200"
                >
                  Freighter wallet is not installed.{' '}
                  <a
                    href="https://www.freighter.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-yellow-100"
                  >
                    Install Freighter extension
                  </a>{' '}
                  to continue.
                </div>
              )
            )}

            {/* Access error */}
            {connectError && (
              <div
                role="alert"
                className="mb-4 rounded-lg bg-red-900/60 border border-red-600 p-3 text-sm text-red-200"
              >
                {connectError}
              </div>
            )}

            {/* Connect Action Buttons */}
            {isMobile ? (
              <div className="space-y-3">
                <button
                  onClick={() => connect('deep-link')}
                  disabled={isConnecting}
                  className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50
                             disabled:cursor-not-allowed px-4 py-3 text-sm font-semibold
                             transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400 flex items-center justify-center space-x-2"
                >
                  <span>{isConnecting ? 'Connecting…' : 'Open in Freighter Mobile'}</span>
                </button>
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full block text-center rounded-lg bg-gray-800 hover:bg-gray-700
                             border border-gray-700 px-4 py-2 text-xs text-gray-300 transition-colors"
                >
                  Don't have Freighter? Download for {mobileOS === 'ios' ? 'iOS' : mobileOS === 'android' ? 'Android' : 'Mobile'}
                </a>
              </div>
            ) : (
              <button
                onClick={() => connect('extension')}
                disabled={isConnecting}
                className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50
                           disabled:cursor-not-allowed px-4 py-3 text-sm font-semibold
                           transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                {isConnecting ? 'Connecting…' : 'Connect Freighter Wallet'}
              </button>
            )}
          </div>
        ) : (
          /* Connected State */
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 shadow-lg flex items-center justify-between">
            <div className="flex flex-col">
              <div className="flex items-center space-x-2">
                <span className="inline-block w-2 h-2 rounded-full bg-green-400"></span>
                <span className="text-sm font-mono text-white">{shortKey}</span>
              </div>
              {connectionMethod && (
                <span className="text-[11px] text-gray-400 capitalize mt-0.5">
                  via {connectionMethod === 'deep-link' ? 'Freighter Mobile' : 'Freighter Extension'}
                </span>
              )}
            </div>
            <button
              onClick={disconnect}
              className="text-xs text-gray-400 hover:text-red-400 transition-colors
                         focus:outline-none focus:ring-1 focus:ring-red-400 rounded px-2 py-1"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>

      {/* Subscription form — only rendered when wallet is connected */}
      {publicKey ? (
        <SubscriptionForm />
      ) : (
        <div className="w-full max-w-lg text-center text-gray-500 text-xs py-4">
          Connect your wallet above to create a new subscription.
        </div>
      )}
    </main>
  );
}
