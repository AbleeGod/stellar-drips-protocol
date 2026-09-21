import { useEffect, useState } from 'react';
import { useWallet } from '@/hooks/useWallet';
import { fetchSubscriptions } from '@/lib/transaction_builder';

/**
 * Shape of a subscription as displayed in the UI.
 */
export interface Subscription {
  /** Unique identifier (could be the contract‑generated ID) */
  id: string;
  /** Human‑readable plan name */
  planName: string;
  /** Amount per billing interval (e.g., "10 XLM") */
  amount: string;
  /** Billing interval description (e.g., "Monthly") */
  interval: string;
  /** ISO string of the next renewal date */
  nextRenewal: string;
  /** Current status – e.g., "Active", "Cancelled", "Pending" */
  status: string;
}

/**
 * Hook that loads the current user's subscriptions.
 */
export function useSubscriptions() {
  const { address } = useWallet(); // address may be undefined until wallet connects
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!address) {
      setSubscriptions([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const raw = await fetchSubscriptions(address);
      // The raw data shape depends on the contract; map it to our UI shape.
      // For now we assume the contract already returns objects matching `Subscription`.
      setSubscriptions(raw as Subscription[]);
    } catch (e: any) {
      console.error('Failed to fetch subscriptions', e);
      setError(e?.message ?? 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  // Load on address change
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  return {
    subscriptions,
    loading,
    error,
    refresh: load,
  };
}
