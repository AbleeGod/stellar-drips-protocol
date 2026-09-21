'use client';

/**
 * useSubscriptions.ts
 *
 * Custom hook to manage active subscription plans for the connected wallet.
 * Supports loading on-chain/cached plans, real-time stats calculation, and one-click cancellation.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useWallet } from './useWallet';
import {
  SubscriptionRecord,
  fetchSubscriptions,
  buildAndSubmitCancel,
} from '@/lib/transaction_builder';
import { CONTRACT_ID, NETWORK_PASSPHRASE, RPC_URL } from '@/constants/network';

export interface UseSubscriptionsResult {
  subscriptions: SubscriptionRecord[];
  isLoading: boolean;
  error: string | null;
  cancellingMerchant: string | null;
  cancelSuccessHash: string | null;
  refetch: () => Promise<void>;
  cancelSubscription: (merchant: string) => Promise<string>;
  stats: {
    totalActive: number;
    totalMonthlyEst: number;
    nextRenewalDate: Date | null;
  };
}

export function useSubscriptions(): UseSubscriptionsResult {
  const { publicKey } = useWallet();
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingMerchant, setCancellingMerchant] = useState<string | null>(null);
  const [cancelSuccessHash, setCancelSuccessHash] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!publicKey) {
      setSubscriptions([]);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const records = await fetchSubscriptions(publicKey, CONTRACT_ID, RPC_URL);
      setSubscriptions(records);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load subscriptions';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [publicKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const cancelSubscription = useCallback(
    async (merchant: string): Promise<string> => {
      if (!publicKey) {
        throw new Error('Wallet not connected');
      }

      setCancellingMerchant(merchant);
      setError(null);
      setCancelSuccessHash(null);

      try {
        const { txHash } = await buildAndSubmitCancel(
          {
            subscriber: publicKey,
            merchant,
          },
          CONTRACT_ID,
          publicKey,
          NETWORK_PASSPHRASE,
          RPC_URL
        );

        setCancelSuccessHash(txHash);
        // Refresh local view
        await loadData();
        return txHash;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Cancellation failed';
        setError(msg);
        throw err;
      } finally {
        setCancellingMerchant(null);
      }
    },
    [publicKey, loadData]
  );

  const stats = useMemo(() => {
    const active = subscriptions.filter((s) => s.status === 'active');
    const totalActive = active.length;

    // Estimate monthly expenditure (normalized to 30 days = 2592000s)
    const totalMonthlyEst = active.reduce((acc, sub) => {
      if (sub.interval <= 0) return acc;
      const periodsPerMonth = 2592000 / sub.interval;
      return acc + sub.amount * periodsPerMonth;
    }, 0);

    const upcomingPayments = active
      .map((s) => s.nextPayment)
      .filter((ts) => ts > Math.floor(Date.now() / 1000))
      .sort((a, b) => a - b);

    const nextRenewalDate = upcomingPayments.length > 0 ? new Date(upcomingPayments[0] * 1000) : null;

    return {
      totalActive,
      totalMonthlyEst: Math.round(totalMonthlyEst * 100) / 100,
      nextRenewalDate,
    };
  }, [subscriptions]);

  return {
    subscriptions,
    isLoading,
    error,
    cancellingMerchant,
    cancelSuccessHash,
    refetch: loadData,
    cancelSubscription,
    stats,
  };
}
