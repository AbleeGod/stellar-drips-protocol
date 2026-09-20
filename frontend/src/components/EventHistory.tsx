'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { RPC_URL, CONTRACT_ID } from '@/constants/network';

export type EventType = 'created' | 'renewed' | 'cancelled' | 'expired';

export interface SubscriptionEvent {
  id: string;
  type: EventType;
  rawType: string;
  ledger: number;
  timestamp: string; // ISO or formatted date
  timestampRaw: number;
  subscriber: string;
  merchant?: string;
  amount: string; // formatted amount
  txHash?: string;
}

const PAGE_SIZE_OPTIONS = [5, 10, 25];

export default function EventHistory() {
  const [contractId, setContractId] = useState<string>(
    CONTRACT_ID || process.env.NEXT_PUBLIC_CONTRACT_ID || ''
  );
  const [events, setEvents] = useState<SubscriptionEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);

  // Filters & Pagination
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Parse Soroban event
  const parseSorobanEvent = (evt: any): SubscriptionEvent | null => {
    try {
      const topicValues: any[] = [];
      if (evt.topic && Array.isArray(evt.topic)) {
        for (const t of evt.topic) {
          try {
            const sc = typeof t === 'string' ? xdr.ScVal.fromXDR(t, 'base64') : t;
            topicValues.push(scValToNative(sc));
          } catch {
            topicValues.push(String(t));
          }
        }
      }

      let dataVal: any = null;
      if (evt.value) {
        try {
          const valXdr = typeof evt.value === 'string' 
            ? xdr.ScVal.fromXDR(evt.value, 'base64') 
            : (evt.value.xdr ? xdr.ScVal.fromXDR(evt.value.xdr, 'base64') : evt.value);
          dataVal = scValToNative(valXdr);
        } catch {
          dataVal = String(evt.value);
        }
      }

      const rawType = String(topicValues[0] ?? '').toLowerCase();
      let eventType: EventType = 'created';
      if (rawType.includes('exec') || rawType.includes('renew')) {
        eventType = 'renewed';
      } else if (rawType.includes('cancel')) {
        eventType = 'cancelled';
      } else if (rawType.includes('expire')) {
        eventType = 'expired';
      } else if (rawType.includes('sub') || rawType.includes('create')) {
        eventType = 'created';
      }

      const subscriber = topicValues[1] ? String(topicValues[1]) : 'Unknown';
      const merchant = topicValues[2] ? String(topicValues[2]) : undefined;
      const amount = dataVal != null ? String(dataVal) : '0';

      const ledgerClosedAt = evt.ledgerClosedAt 
        ? new Date(evt.ledgerClosedAt).toISOString()
        : (evt.timestamp ? new Date(evt.timestamp * 1000).toISOString() : new Date().toISOString());

      return {
        id: evt.id || `${evt.ledger || 0}_${evt.pagingToken || Math.random()}`,
        type: eventType,
        rawType,
        ledger: Number(evt.ledger || 0),
        timestamp: ledgerClosedAt,
        timestampRaw: new Date(ledgerClosedAt).getTime(),
        subscriber,
        merchant,
        amount,
        txHash: evt.txHash,
      };
    } catch (e) {
      console.warn('Failed to parse event:', e);
      return null;
    }
  };

  const fetchEvents = useCallback(async () => {
    const targetContract = contractId.trim();
    if (!targetContract) {
      setError('Please provide a valid Contract ID to fetch events.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Try fetching via Soroban RPC Server
      const server = new rpc.Server(RPC_URL);
      const latestLedgerRes = await server.getLatestLedger();
      const startLedger = Math.max(1, latestLedgerRes.sequence - 50000);

      let foundEvents: any[] = [];
      try {
        const eventsResponse = await server.getEvents({
          startLedger,
          filters: [
            {
              type: 'contract',
              contractIds: [targetContract],
            },
          ],
        });
        foundEvents = eventsResponse.events || [];
      } catch (rpcErr) {
        // Fallback: direct JSON-RPC POST
        const resp = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getEvents',
            params: {
              startLedger,
              filters: [{ type: 'contract', contractIds: [targetContract] }],
            },
          }),
        });
        const data = await resp.json();
        if (data.result?.events) {
          foundEvents = data.result.events;
        } else {
          throw rpcErr;
        }
      }

      const parsed = foundEvents
        .map(parseSorobanEvent)
        .filter((e): e is SubscriptionEvent => e !== null)
        .sort((a, b) => b.timestampRaw - a.timestampRaw);

      setEvents(parsed);
      setLastFetched(new Date());
    } catch (err: any) {
      console.error('Event fetch error:', err);
      setError(
        err.message || 'Unable to connect to Stellar RPC. Please verify the network and contract ID.'
      );
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    if (contractId.trim()) {
      void fetchEvents();
    }
  }, [fetchEvents, contractId]);

  // Filtering
  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      if (selectedType !== 'all' && evt.type !== selectedType) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const matchesSub = evt.subscriber.toLowerCase().includes(term);
        const matchesType = evt.type.toLowerCase().includes(term);
        const matchesMerch = evt.merchant?.toLowerCase().includes(term) ?? false;
        if (!matchesSub && !matchesType && !matchesMerch) return false;
      }
      return true;
    });
  }, [events, selectedType, searchTerm]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize));
  const paginatedEvents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEvents.slice(start, start + pageSize);
  }, [filteredEvents, currentPage, pageSize]);

  // Client-side CSV export
  const exportToCSV = () => {
    if (filteredEvents.length === 0) return;

    const headers = ['Event ID', 'Type', 'Timestamp', 'Ledger', 'Subscriber', 'Merchant', 'Amount'];
    const rows = filteredEvents.map((evt) => [
      `"${evt.id}"`,
      `"${evt.type}"`,
      `"${evt.timestamp}"`,
      evt.ledger,
      `"${evt.subscriber}"`,
      `"${evt.merchant || ''}"`,
      `"${evt.amount}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `drips-events-${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getTypeBadge = (type: EventType) => {
    switch (type) {
      case 'created':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-900/60 text-green-300 border border-green-700">
            Created
          </span>
        );
      case 'renewed':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-900/60 text-blue-300 border border-blue-700">
            Renewed
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-900/60 text-red-300 border border-red-700">
            Cancelled
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-900/60 text-amber-300 border border-amber-700">
            Expired
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-800 text-gray-300">
            {type}
          </span>
        );
    }
  };

  return (
    <section
      aria-labelledby="event-history-title"
      className="w-full max-w-4xl mx-auto my-8 bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl"
    >
      {/* Title & Header controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-800">
        <div>
          <h2 id="event-history-title" className="text-2xl font-bold text-white tracking-tight">
            Subscription Event History
          </h2>
          <p className="text-gray-400 text-sm mt-1">
            Real-time on-chain lifecycle analytics via Soroban RPC
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={exportToCSV}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center px-3.5 py-2 border border-gray-700 rounded-lg text-sm font-medium text-gray-200 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Export events log to CSV file"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export CSV
          </button>

          <button
            onClick={() => void fetchEvents()}
            disabled={loading}
            className="inline-flex items-center px-3.5 py-2 border border-blue-600 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
            aria-label="Refresh contract event logs"
          >
            {loading ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Syncing...
              </>
            ) : (
              <>
                <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Refresh
              </>
            )}
          </button>
        </div>
      </div>

      {/* Contract configuration banner */}
      <div className="my-4 p-3.5 bg-gray-800/60 rounded-xl border border-gray-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-gray-400 font-medium">Contract:</span>
          <input
            type="text"
            value={contractId}
            onChange={(e) => setContractId(e.target.value)}
            placeholder="C... (Soroban Contract ID)"
            className="bg-gray-900 border border-gray-700 rounded px-2.5 py-1 text-xs font-mono text-gray-200 focus:outline-none focus:border-blue-500 w-64 sm:w-80"
            aria-label="Soroban Subscription Contract ID"
          />
        </div>
        {lastFetched && (
          <span className="text-xs text-gray-400">
            Last synced: {lastFetched.toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Error display */}
      {error && (
        <div role="alert" className="my-4 p-4 rounded-xl bg-red-950/60 border border-red-800 text-red-200 text-sm">
          {error}
        </div>
      )}

      {/* Filters bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 my-4">
        <div className="flex items-center gap-2">
          <label htmlFor="event-type-filter" className="text-xs font-medium text-gray-400">
            Filter:
          </label>
          <select
            id="event-type-filter"
            value={selectedType}
            onChange={(e) => {
              setSelectedType(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Events</option>
            <option value="created">Created</option>
            <option value="renewed">Renewed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="event-search" className="sr-only">
            Search events
          </label>
          <input
            id="event-search"
            type="search"
            placeholder="Search address..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500 w-48 sm:w-60"
          />
        </div>
      </div>

      {/* Events Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-800 mt-2">
        <table className="w-full text-left text-sm text-gray-300" aria-label="Subscription lifecycle events">
          <caption className="sr-only">List of on-chain subscription events</caption>
          <thead className="bg-gray-800/80 text-xs font-semibold uppercase tracking-wider text-gray-400 border-b border-gray-800">
            <tr>
              <th scope="col" className="px-4 py-3">Type</th>
              <th scope="col" className="px-4 py-3">Timestamp</th>
              <th scope="col" className="px-4 py-3">Subscriber</th>
              <th scope="col" className="px-4 py-3">Amount</th>
              <th scope="col" className="px-4 py-3 text-right">Ledger</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800 bg-gray-900/50">
            {paginatedEvents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500 text-sm">
                  {loading ? 'Fetching contract events from Stellar...' : 'No subscription events found matching filters.'}
                </td>
              </tr>
            ) : (
              paginatedEvents.map((evt) => (
                <tr key={evt.id} className="hover:bg-gray-800/40 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap font-medium">
                    {getTypeBadge(evt.type)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-400">
                    {new Date(evt.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-blue-400">
                    <span title={evt.subscriber}>
                      {evt.subscriber.length > 14
                        ? `${evt.subscriber.slice(0, 6)}…${evt.subscriber.slice(-6)}`
                        : evt.subscriber}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-100">
                    {evt.amount}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-right font-mono text-gray-400">
                    #{evt.ledger}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-4 pt-4 border-t border-gray-800 text-xs text-gray-400">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 focus:outline-none"
            aria-label="Rows per page"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <span className="ml-2">
            Showing {filteredEvents.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{' '}
            {Math.min(currentPage * pageSize, filteredEvents.length)} of {filteredEvents.length} events
          </span>
        </div>

        <nav aria-label="Pagination" className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="px-2.5 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed border border-gray-700 text-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
            aria-label="Previous page"
          >
            Previous
          </button>

          <span className="px-3 py-1 font-mono text-gray-300">
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="px-2.5 py-1.5 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed border border-gray-700 text-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
            aria-label="Next page"
          >
            Next
          </button>
        </nav>
      </div>
    </section>
  );
}
