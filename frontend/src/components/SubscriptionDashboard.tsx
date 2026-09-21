'use client';

import { useSubscriptions, Subscription } from '@/hooks/useSubscriptions';
import { cancelSubscription } from '@/lib/transaction_builder';
import { useState } from 'react';

export default function SubscriptionDashboard() {
  const { subscriptions, loading, error, refresh } = useSubscriptions();
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const handleCancel = async (id: string) => {
    if (!window.confirm('Are you sure you want to cancel this subscription?')) return;
    setCancellingId(id);
    try {
      await cancelSubscription(id);
      await refresh();
    } catch (e: any) {
      alert(`Cancel failed: ${e?.message ?? 'unknown error'}`);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="p-4">
      <h2 className="text-2xl font-semibold mb-6">Your Subscriptions</h2>

      {loading && <p className="text-gray-600">Loading subscriptions...</p>}
      {error && <p className="text-red-500">{error}</p>}

      {!loading && subscriptions.length === 0 && (
        <p className="text-gray-500">You have no active subscriptions.</p>
      )}

      {!loading && subscriptions.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full bg-white border border-gray-200">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-4 py-2 text-left">Plan</th>
                <th className="px-4 py-2 text-left">Amount</th>
                <th className="px-4 py-2 text-left">Interval</th>
                <th className="px-4 py-2 text-left">Next Renewal</th>
                <th className="px-4 py-2 text-left">Status</th>
                <th className="px-4 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((sub: Subscription) => (
                <tr key={sub.id} className="border-t">
                  <td className="px-4 py-2">{sub.planName}</td>
                  <td className="px-4 py-2">{sub.amount}</td>
                  <td className="px-4 py-2">{sub.interval}</td>
                  <td className="px-4 py-2">
                    {new Date(sub.nextRenewal).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2">{sub.status}</td>
                  <td className="px-4 py-2">
                    {sub.status !== 'Cancelled' && (
                      <button
                        disabled={cancellingId === sub.id}
                        className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded disabled:opacity-50"
                        onClick={() => handleCancel(sub.id)}
                      >
                        {cancellingId === sub.id ? 'Cancelling…' : 'Cancel'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
