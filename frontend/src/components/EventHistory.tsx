'use client';

/**
 * EventHistory.tsx
 *
 * On-chain subscription analytics and lifecycle event history viewer.
 * Requirements (Issue #4):
 * - Fetches contract events using Stellar RPC getEvents filtered by contract ID
 * - Displays event type, timestamp, subscriber address, and amount in a paginated table
 * - Event types colour-coded: created (green), renewed (blue), cancelled (red), expired (amber)
 * - CSV export button for event log (client-side, no server round-trip)
 * - Accessible table with aria labels, keyboard navigation, responsive layout
 * - NEXT_PUBLIC_CONTRACT_ID env variable used for contract address
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { fetchContractEvents, ProtocolEvent } from '@/lib/transaction_builder';
import { CONTRACT_ID } from '@/constants/network';

const PAGE_SIZE = 10;

function formatAddress(addr: string): string {
  if (!addr || addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-6)}`;
}

export default function EventHistory() {
  const contractAddress = process.env.NEXT_PUBLIC_CONTRACT_ID || CONTRACT_ID;

  const [events, setEvents] = useState<ProtocolEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchSubscriber, setSearchSubscriber] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [copiedTx, setCopiedTx] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchContractEvents(contractAddress);
      setEvents(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch on-chain events';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [contractAddress]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Filtering
  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      if (selectedType !== 'all' && evt.type !== selectedType) return false;
      if (searchSubscriber.trim()) {
        const query = searchSubscriber.trim().toLowerCase();
        return (
          evt.subscriber.toLowerCase().includes(query) ||
          evt.merchant.toLowerCase().includes(query) ||
          (evt.txHash && evt.txHash.toLowerCase().includes(query))
        );
      }
      return true;
    });
  }, [events, selectedType, searchSubscriber]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE));
  const paginatedEvents = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredEvents.slice(start, start + PAGE_SIZE);
  }, [filteredEvents, currentPage]);

  // Client-side CSV export
  const exportToCSV = () => {
    if (filteredEvents.length === 0) return;

    const headers = ['Event ID', 'Type', 'Timestamp', 'Date UTC', 'Subscriber', 'Merchant', 'Amount (USDC)', 'Tx Hash'];
    const rows = filteredEvents.map((evt) => [
      evt.id,
      evt.type,
      evt.timestamp,
      new Date(evt.timestamp * 1000).toISOString(),
      evt.subscriber,
      evt.merchant,
      evt.amount,
      evt.txHash || '',
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `stellar_drips_events_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedTx(text);
    setTimeout(() => setCopiedTx(null), 2000);
  };

  // Colour badge mapping
  const renderBadge = (type: ProtocolEvent['type']) => {
    switch (type) {
      case 'created':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-950 text-emerald-300 border border-emerald-800/80">
            ● Created
          </span>
        );
      case 'renewed':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-950 text-blue-300 border border-blue-800/80">
            ● Renewed
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-950 text-red-300 border border-red-800/80">
            ● Cancelled
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-950 text-amber-300 border border-amber-800/80">
            ● Expired
          </span>
        );
      default:
        return <span className="text-xs text-gray-400 capitalize">{type}</span>;
    }
  };

  return (
    <section aria-label="On-chain subscription event history" className="w-full max-w-5xl space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-800">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">On-Chain Subscription Events</h2>
          <p className="text-gray-400 text-sm mt-1">
            Audit protocol lifecycle events emitted by contract <span className="font-mono text-gray-300">{formatAddress(contractAddress)}</span>
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => loadEvents()}
            disabled={isLoading}
            className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-gray-900 hover:bg-gray-800 border border-gray-700 rounded-lg transition disabled:opacity-50"
            aria-label="Refresh events from Stellar RPC"
          >
            {isLoading ? 'Fetching…' : '↻ Refresh'}
          </button>
          <button
            onClick={exportToCSV}
            disabled={filteredEvents.length === 0}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition shadow-md shadow-emerald-950/40 disabled:opacity-50 flex items-center space-x-1.5"
            aria-label="Export displayed event history to CSV"
          >
            <span>↓ Export CSV</span>
          </button>
        </div>
      </div>

      {/* Analytics Metric Highlights */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-3.5">
          <span className="text-xs text-gray-400 uppercase tracking-wider">Total Events</span>
          <p className="text-xl font-bold text-white mt-0.5">{events.length}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-3.5">
          <span className="text-xs text-emerald-400 uppercase tracking-wider">Created</span>
          <p className="text-xl font-bold text-emerald-300 mt-0.5">
            {events.filter((e) => e.type === 'created').length}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-3.5">
          <span className="text-xs text-blue-400 uppercase tracking-wider">Renewed</span>
          <p className="text-xl font-bold text-blue-300 mt-0.5">
            {events.filter((e) => e.type === 'renewed').length}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-3.5">
          <span className="text-xs text-red-400 uppercase tracking-wider">Cancelled/Expired</span>
          <p className="text-xl font-bold text-red-300 mt-0.5">
            {events.filter((e) => e.type === 'cancelled' || e.type === 'expired').length}
          </p>
        </div>
      </div>

      {/* Search & Type Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gray-900/80 border border-gray-800 p-3 rounded-xl">
        <div className="flex items-center space-x-2">
          <label htmlFor="eventTypeFilter" className="text-xs text-gray-400 font-medium">
            Filter:
          </label>
          <select
            id="eventTypeFilter"
            value={selectedType}
            onChange={(e) => {
              setSelectedType(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-gray-800 border border-gray-700 text-xs text-white rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-blue-500 focus:outline-none"
          >
            <option value="all">All Events</option>
            <option value="created">Created</option>
            <option value="renewed">Renewed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        <div className="flex-1 max-w-sm">
          <label htmlFor="subscriberSearch" className="sr-only">Search by address</label>
          <input
            id="subscriberSearch"
            type="text"
            placeholder="Search address or Tx hash…"
            value={searchSubscriber}
            onChange={(e) => {
              setSearchSubscriber(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full bg-gray-800 border border-gray-700 text-xs text-white rounded-lg px-3 py-1.5 placeholder-gray-500 focus:ring-1 focus:ring-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div role="alert" className="bg-red-950/80 border border-red-800 p-4 rounded-xl text-sm text-red-200">
          ⚠️ {error}
        </div>
      )}

      {/* Table Container */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-300" role="table" aria-label="Subscription Events Table">
            <thead className="bg-gray-800/80 text-gray-400 uppercase tracking-wider text-[11px] border-b border-gray-700">
              <tr>
                <th scope="col" className="px-4 py-3">Type</th>
                <th scope="col" className="px-4 py-3">Timestamp (UTC)</th>
                <th scope="col" className="px-4 py-3">Subscriber</th>
                <th scope="col" className="px-4 py-3">Merchant</th>
                <th scope="col" className="px-4 py-3 text-right">Amount</th>
                <th scope="col" className="px-4 py-3 text-right">Transaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-500">
                    <span className="inline-block animate-spin mr-2">⟳</span> Fetching contract events from Stellar RPC…
                  </td>
                </tr>
              ) : paginatedEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-500">
                    No matching events found.
                  </td>
                </tr>
              ) : (
                paginatedEvents.map((evt) => {
                  const dateStr = new Date(evt.timestamp * 1000).toLocaleString();
                  return (
                    <tr key={evt.id} className="hover:bg-gray-800/40 transition">
                      <td className="px-4 py-3 whitespace-nowrap">{renderBadge(evt.type)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-gray-400 font-mono text-[11px]">{dateStr}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono">
                        <button
                          onClick={() => handleCopy(evt.subscriber)}
                          className="hover:text-blue-300 transition"
                          title="Click to copy subscriber address"
                        >
                          {formatAddress(evt.subscriber)}
                        </button>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-gray-400">
                        {formatAddress(evt.merchant)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-white">
                        {evt.amount} <span className="text-[10px] text-gray-400 font-normal">USDC</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        {evt.txHash ? (
                          <a
                            href={`https://stellar.expert/explorer/testnet/tx/${evt.txHash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-blue-400 hover:text-blue-200 underline text-[11px]"
                            title="View on Stellar Expert"
                          >
                            {evt.txHash.slice(0, 8)}… ↗
                          </a>
                        ) : (
                          <span className="text-gray-600 font-mono">L-{evt.ledger}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        {!isLoading && filteredEvents.length > PAGE_SIZE && (
          <nav
            aria-label="Table pagination"
            className="flex items-center justify-between px-4 py-3 bg-gray-800/50 border-t border-gray-800 text-xs text-gray-400"
          >
            <span>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredEvents.length)} of{' '}
              {filteredEvents.length} events
            </span>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-2.5 py-1 rounded bg-gray-800 border border-gray-700 hover:bg-gray-700 disabled:opacity-40 transition"
                aria-label="Previous page"
              >
                ← Prev
              </button>
              <span className="font-semibold text-white px-2">
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-2.5 py-1 rounded bg-gray-800 border border-gray-700 hover:bg-gray-700 disabled:opacity-40 transition"
                aria-label="Next page"
              >
                Next →
              </button>
            </div>
          </nav>
        )}
      </div>
    </section>
  );
}
