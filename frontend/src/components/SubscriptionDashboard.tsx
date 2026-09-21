'use client';

/**
 * SubscriptionDashboard.tsx
 *
 * Full-featured subscription management dashboard for SorobanPay.
 * Displays active plans, renewal intervals, payment amounts, and handles cancellation.
 */

import React, { useState } from 'react';
import Link from 'next/link';
import { useWallet } from '@/hooks/useWallet';
import { useSubscriptions } from '@/hooks/useSubscriptions';
import { SubscriptionRecord } from '@/lib/transaction_builder';

function formatInterval(seconds: number): string {
  if (seconds >= 31536000) {
    const years = Math.round(seconds / 31536000);
    return `${years} year${years > 1 ? 's' : ''}`;
  }
  if (seconds >= 2592000) {
    const months = Math.round(seconds / 2592000);
    return `${months} month${months > 1 ? 's' : ''}`;
  }
  if (seconds >= 604800) {
    const weeks = Math.round(seconds / 604800);
    return `${weeks} week${weeks > 1 ? 's' : ''}`;
  }
  const days = Math.round(seconds / 86400);
  return `${days} day${days > 1 ? 's' : ''}`;
}

function formatRelativeTime(targetDate: Date): string {
  const diffSecs = Math.round((targetDate.getTime() - Date.now()) / 1000);
  if (diffSecs < 0) return 'Renewal due now';
  const days = Math.floor(diffSecs / 86400);
  if (days > 1) return `in ${days} days`;
  if (days === 1) return 'tomorrow';
  const hours = Math.floor(diffSecs / 3600);
  if (hours > 0) return `in ${hours} hours`;
  return 'in < 1 hour';
}

function truncateAddress(addr: string): string {
  if (!addr || addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-6)}`;
}

export default function SubscriptionDashboard() {
  const { publicKey } = useWallet();
  const {
    subscriptions,
    isLoading,
    error,
    cancellingMerchant,
    cancelSuccessHash,
    refetch,
    cancelSubscription,
    stats,
  } = useSubscriptions();

  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [confirmCancelSub, setConfirmCancelSub] = useState<SubscriptionRecord | null>(null);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedAddress(text);
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  const handleExecuteCancel = async () => {
    if (!confirmCancelSub) return;
    try {
      await cancelSubscription(confirmCancelSub.merchant);
      setConfirmCancelSub(null);
    } catch {
      // Error is tracked in hook
    }
  };

  return (
    <div className="w-full max-w-4xl space-y-6">
      {/* Top Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-800">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Active Subscriptions</h2>
          <p className="text-gray-400 text-sm mt-1">
            Manage your on-chain recurring streaming authorizations and next billing dates.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => refetch()}
            disabled={isLoading}
            className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-gray-900 hover:bg-gray-800 border border-gray-700 rounded-lg transition disabled:opacity-50"
          >
            {isLoading ? 'Refreshing…' : '↻ Refresh'}
          </button>
          <Link
            href="/"
            className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition shadow-md shadow-blue-900/30"
          >
            + New Subscription
          </Link>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-gray-900/90 border border-gray-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Active Plans</p>
          <p className="text-2xl font-extrabold text-white mt-1">{stats.totalActive}</p>
          <p className="text-xs text-green-400 mt-1">✓ On-chain verified</p>
        </div>

        <div className="bg-gray-900/90 border border-gray-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Est. Monthly Spend</p>
          <p className="text-2xl font-extrabold text-blue-400 mt-1">
            {stats.totalMonthlyEst} <span className="text-sm text-gray-400 font-normal">USDC</span>
          </p>
          <p className="text-xs text-gray-400 mt-1">Automated withdrawals</p>
        </div>

        <div className="bg-gray-900/90 border border-gray-800 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wider">Next Renewal</p>
          <p className="text-xl font-bold text-white mt-1 truncate">
            {stats.nextRenewalDate ? formatRelativeTime(stats.nextRenewalDate) : 'None pending'}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            {stats.nextRenewalDate ? stats.nextRenewalDate.toLocaleDateString() : 'No upcoming payments'}
          </p>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="bg-red-950/80 border border-red-800 p-4 rounded-xl text-sm text-red-200 flex items-start justify-between">
          <span>⚠️ {error}</span>
          <button onClick={() => refetch()} className="underline ml-3 font-semibold hover:text-white">
            Retry
          </button>
        </div>
      )}

      {cancelSuccessHash && (
        <div className="bg-emerald-950/80 border border-emerald-800 p-4 rounded-xl text-sm text-emerald-200">
          <p className="font-semibold">✓ Subscription successfully cancelled on-chain!</p>
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${cancelSuccessHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs underline text-emerald-300 hover:text-white break-all mt-1 inline-block"
          >
            View tx {cancelSuccessHash} ↗
          </a>
        </div>
      )}

      {/* Main Content Area */}
      {!publicKey ? (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center space-y-4">
          <div className="text-4xl">🔌</div>
          <h3 className="text-lg font-semibold text-white">Connect Wallet to View Subscriptions</h3>
          <p className="text-sm text-gray-400 max-w-md mx-auto">
            Please connect your Freighter or mobile wallet to inspect your active automated payments and renewal dates.
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-xl transition"
          >
            Connect Wallet
          </Link>
        </div>
      ) : isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="animate-pulse bg-gray-900 border border-gray-800 rounded-xl p-5 h-28" />
          ))}
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-12 text-center space-y-4">
          <div className="text-4xl">💧</div>
          <h3 className="text-lg font-semibold text-white">No Active Subscriptions Found</h3>
          <p className="text-sm text-gray-400 max-w-md mx-auto">
            You do not currently have any active automated payment streams created under this wallet.
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-xl transition"
          >
            Create Your First Plan
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {subscriptions.map((sub) => {
            const isCancelling = cancellingMerchant === sub.merchant;
            const renewalDate = new Date(sub.nextPayment * 1000);
            const isCanceled = sub.status === 'canceled';

            return (
              <div
                key={`${sub.subscriber}-${sub.merchant}`}
                className={`bg-gray-900/90 border rounded-xl p-5 transition shadow-sm ${
                  isCanceled ? 'border-gray-800 opacity-60' : 'border-gray-800 hover:border-gray-700'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Left Column: Plan & Merchant Details */}
                  <div className="space-y-1.5">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-white text-base">
                        {sub.planName || 'Recurring Subscription Plan'}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          isCanceled
                            ? 'bg-gray-800 text-gray-400'
                            : 'bg-emerald-950 text-emerald-300 border border-emerald-800/60'
                        }`}
                      >
                        {isCanceled ? 'Canceled' : 'Active'}
                      </span>
                    </div>

                    <div className="text-xs text-gray-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>Merchant:</span>
                      <span className="font-mono text-gray-300">{truncateAddress(sub.merchant)}</span>
                      <button
                        onClick={() => handleCopy(sub.merchant)}
                        className="text-blue-400 hover:text-blue-300"
                        title="Copy full address"
                      >
                        {copiedAddress === sub.merchant ? '✓ copied' : 'copy'}
                      </button>
                    </div>

                    <div className="text-xs text-gray-400 flex items-center space-x-1">
                      <span>Token Contract:</span>
                      <span className="font-mono text-gray-400">{truncateAddress(sub.token)}</span>
                    </div>
                  </div>

                  {/* Middle Column: Pricing & Renewal Information */}
                  <div className="flex sm:space-x-8 items-center justify-between md:justify-center border-t md:border-t-0 pt-3 md:pt-0 border-gray-800">
                    <div>
                      <p className="text-xs text-gray-400">Payment Amount</p>
                      <p className="text-lg font-bold text-white">
                        {sub.amount}{' '}
                        <span className="text-xs text-gray-400 font-normal">/ {formatInterval(sub.interval)}</span>
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-400">Next Billing Date</p>
                      <p className="text-sm font-semibold text-gray-200">
                        {isCanceled ? 'None (Inactive)' : renewalDate.toLocaleDateString()}
                      </p>
                      {!isCanceled && (
                        <p className="text-xs text-blue-400">{formatRelativeTime(renewalDate)}</p>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Actions */}
                  <div className="flex items-center justify-end pt-2 md:pt-0">
                    {!isCanceled ? (
                      <button
                        onClick={() => setConfirmCancelSub(sub)}
                        disabled={isCancelling}
                        className="px-4 py-2 text-xs font-semibold text-red-400 hover:text-white hover:bg-red-600/80 border border-red-900/60 rounded-lg transition disabled:opacity-50"
                      >
                        {isCancelling ? 'Revoking…' : 'Cancel Plan'}
                      </button>
                    ) : (
                      <span className="text-xs text-gray-500 italic">Terminated</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmCancelSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h4 className="text-lg font-bold text-white">Confirm Subscription Cancellation</h4>
            <p className="text-sm text-gray-300">
              Are you sure you want to cancel your recurring subscription to{' '}
              <span className="font-mono text-blue-300">{truncateAddress(confirmCancelSub.merchant)}</span>?
            </p>
            <p className="text-xs text-gray-400">
              This action submits a signed transaction to the Soroban smart contract to permanently remove authorization. No future automatic withdrawals will occur.
            </p>
            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                onClick={() => setConfirmCancelSub(null)}
                className="px-4 py-2 text-xs font-medium text-gray-300 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-lg transition"
              >
                Keep Active
              </button>
              <button
                onClick={handleExecuteCancel}
                disabled={Boolean(cancellingMerchant)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition shadow-md shadow-red-900/30 disabled:opacity-50"
              >
                {cancellingMerchant ? 'Revoking…' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
