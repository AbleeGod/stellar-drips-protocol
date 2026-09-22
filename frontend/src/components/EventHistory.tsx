import React, { useState, useEffect, useMemo } from 'react';
import { Download, ChevronLeft, ChevronRight, AlertCircle, Loader2 } from 'lucide-react';

/**
 * Interface representing a subscription event from the Soroban contract.
 */
interface ContractEvent {
  type: 'created' | 'renewed' | 'cancelled' | 'expired';
  timestamp: number;
  subscriber: string;
  amount: string;
  ledger: number;
}

/**
 * Fetches contract events using Stellar RPC.
 * In a production environment, this would ideally be moved to a dedicated lib file.
 */
async function fetchContractEvents(contractId: string): Promise<ContractEvent[]> {
  const HORIZON_URL = process.env.NEXT_PUBLIC_HORIZON_URL || 'https://soroban-testnet.stellar.org';
  
  const response = await fetch(`${HORIZON_URL}/getEvents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filters: [{ type: "contract", contractIds: [contractId] }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch events: ${response.statusText}`);
  }

  const data = await response.json();
  
  // Map the RPC response to our internal ContractEvent type.
  // Note: The exact mapping depends on the Soroban event emission structure.
  return (data.events || []).map((event: any) => ({
    type: event.type,
    timestamp: event.timestamp,
    subscriber: event.data?.subscriber || 'Unknown',
    amount: event.data?.amount || '0',
    ledger: event.ledger,
  }));
}

const EventHistory: React.FC = () => {
  const [events, setEvents] = useState<ContractEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage] = useState<number>(10);

  const contractId = process.env.NEXT_PUBLIC_CONTRACT_ID;

  useEffect(() => {
    const loadEvents = async () => {
      if (!contractId) {
        setError("NEXT_PUBLIC_CONTRACT_ID is not defined.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const fetchedEvents = await fetchContractEvents(contractId);
        // Sort events by timestamp descending (newest first)
        const sortedEvents = fetchedEvents.sort((a, b) => b.timestamp - a.timestamp);
        setEvents(sortedEvents);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred while fetching events.');
      } finally {
        setLoading(false);
      }
    };

    loadEvents();
  }, [contractId]);

  const getTypeStyles = (type: string) => {
    switch (type) {
      case 'created': return 'bg-green-100 text-green-800 border-green-200';
      case 'renewed': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
      case 'expired': return 'bg-amber-100 text-amber-800 border-amber-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const exportToCSV = () => {
    if (events.length === 0) return;

    const headers = ['Type', 'Timestamp', 'Subscriber', 'Amount', 'Ledger'];
    const rows = events.map(e => [
      e.type,
      new Date(e.timestamp).toISOString(),
      e.subscriber,
      e.amount,
      e.ledger
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `subscription_events_${new Date().toISOString()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const paginatedEvents = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return events.slice(start, start + itemsPerPage);
  }, [events, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(events.length / itemsPerPage);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4" aria-busy="true">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-gray-500 font-medium">Loading event history...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center p-4 mb-4 text-red-800 border border-red-300 rounded-lg bg-red-50" role="alert">
        <AlertCircle className="flex-shrink-0 w-5 h-5 mr-3" />
        <div className="text-sm font-medium">{error}</div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-gray-900">Subscription Event History</h2>
        <button
          onClick={exportToCSV}
          disabled={events.length === 0}
          className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          aria-label="Export event log to CSV"
        >
          <Download className="w-4 h-4 mr-2" />
          Export CSV
        </button>
      </div>

      <div className="overflow-x-auto bg-white rounded-lg border border-gray-200 shadow-sm">
        <table className="min-w-full divide-y divide-gray-200" aria-label="Subscription event history table">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Timestamp</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Subscriber</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {paginatedEvents.length > 0 ? (
              paginatedEvents.map((event, idx) => (
                <tr key={`${event.ledger}-${idx}`} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${getTypeStyles(event.type)}`}>
                      {event.type.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(event.timestamp).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-900">
                    {event.subscriber.length > 12 
                      ? `${event.subscriber.slice(0, 6)}...${event.subscriber.slice(-6)}` 
                      : event.subscriber}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {event.amount}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="px-6 py-10 text-center text-sm text-gray-500">
                  No events found for this contract.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {events.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-2">
          <p className="text-sm text-gray-700 order-2 sm:order-1">
            Showing <span className="font-medium">{Math.min((currentPage - 1) * itemsPerPage + 1, events.length)}</span> to{' '} 
            <span className="font-medium">{Math.min(currentPage * itemsPerPage, events.length)}</span> of{' '} 
            <span className="font-medium">{events.length}</span> events
          </p>
          <div className="inline-flex items-center space-x-2 order-1 sm:order-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-gray-700">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              aria-label="Next page"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default EventHistory;