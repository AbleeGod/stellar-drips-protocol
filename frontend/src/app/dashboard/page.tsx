'use client';

/**
 * app/dashboard/page.tsx
 *
 * Dedicated Subscription Dashboard Route for SorobanPay.
 * Displays active recurring plans, payment dates, and allows management/cancellation.
 */

import Link from 'next/link';
import SubscriptionDashboard from '@/components/SubscriptionDashboard';
import { useWallet } from '@/hooks/useWallet';

export default function DashboardPage() {
  const { publicKey, disconnect, connect, isConnecting, freighterInstalled } = useWallet();

  const shortKey = publicKey
    ? `${publicKey.slice(0, 6)}…${publicKey.slice(-4)}`
    : null;

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-10 bg-gray-950 text-white">
      {/* Top Navbar */}
      <nav className="w-full max-w-4xl flex items-center justify-between pb-6 mb-8 border-b border-gray-800">
        <Link href="/" className="flex items-center space-x-2 text-white hover:text-blue-400 transition">
          <span className="text-xl font-extrabold tracking-tight">SorobanPay</span>
          <span className="text-xs bg-blue-900/60 text-blue-300 border border-blue-700/50 px-2 py-0.5 rounded-full">
            Drips Protocol
          </span>
        </Link>

        <div className="flex items-center space-x-3">
          <Link
            href="/"
            className="text-xs text-gray-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-gray-900 transition"
          >
            ← Create Plan
          </Link>

          {publicKey ? (
            <div className="flex items-center space-x-2 bg-gray-900 border border-gray-800 rounded-xl px-3 py-1.5 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="font-mono text-gray-200">{shortKey}</span>
              <button
                onClick={disconnect}
                className="text-gray-400 hover:text-red-400 ml-1 transition"
                title="Disconnect wallet"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={connect}
              disabled={isConnecting || !freighterInstalled}
              className="text-xs font-semibold px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-white transition disabled:opacity-50"
            >
              {isConnecting ? 'Connecting…' : 'Connect Wallet'}
            </button>
          )}
        </div>
      </nav>

      {/* Main Dashboard Component */}
      <SubscriptionDashboard />
    </main>
  );
}
