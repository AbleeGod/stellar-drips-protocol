import React, { useEffect, useState } from 'react';
import { fetchContractEvents } from '../lib/transaction_builder';
import { xdr, scValToNative } from '@stellar/stellar-sdk';

const EVENT_COLORS: Record<string, string> = {
  created: "bg-green-100 text-green-800",
  subscribe: "bg-green-100 text-green-800", 
  renewed: "bg-blue-100 text-blue-800",
  executed: "bg-blue-100 text-blue-800",
  cancelled: "bg-red-100 text-red-800",
  expired: "bg-amber-100 text-amber-800",
};

interface ContractEvent {
  id: string;
  type: string;
  timestamp: string;
  subscriber: string;
  amount: string;
}

const ITEMS_PER_PAGE = 10;

export const EventHistory: React.FC = () => {
  const [events, setEvents] = useState<ContractEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    const loadEvents = async () => {
      try {
        setLoading(true);
        const contractId = process.env.NEXT_PUBLIC_CONTRACT_ID;
        if (!contractId) {
          throw new Error("NEXT_PUBLIC_CONTRACT_ID is not defined");
        }
        const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org";
        const startLedger = parseInt(process.env.NEXT_PUBLIC_START_LEDGER || "0", 10);
        
        const response = await fetchContractEvents(contractId, rpcUrl, startLedger);
        
        const parsedEvents: ContractEvent[] = response.events.map((record: any) => {
          let type = "unknown";
          let subscriber = "unknown";
          let amount = "0";
          
          try {
            if (record.topic && record.topic.length > 0) {
              const topicVal = xdr.ScVal.fromXDR(record.topic[0], "base64");
              type = scValToNative(topicVal);
            }
            if (record.topic && record.topic.length > 1) {
              const subVal = xdr.ScVal.fromXDR(record.topic[1], "base64");
              subscriber = scValToNative(subVal);
            }
            if (record.value) {
              const val = xdr.ScVal.fromXDR(record.value.xdr, "base64");
              amount = scValToNative(val).toString();
            }
          } catch(e) {
            console.warn("Failed to parse event", record, e);
          }

          return {
            id: record.id,
            type,
            timestamp: record.ledgerClosedAt || new Date().toISOString(),
            subscriber,
            amount
          };
        });

        setEvents(parsedEvents);
      } catch (err: any) {
        setError(err.message || "Failed to fetch events");
      } finally {
        setLoading(false);
      }
    };

    loadEvents();
  }, []);

  const totalPages = Math.ceil(events.length / ITEMS_PER_PAGE);
  const paginatedEvents = events.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const exportCSV = () => {
    const headers = ["ID", "Type", "Timestamp", "Subscriber", "Amount"];
    const rows = events.map(e => [e.id, e.type, e.timestamp, e.subscriber, e.amount]);
    const csvContent = "data:text/csv;charset=utf-8," 
        + headers.join(",") + "\n" 
        + rows.map(e => e.join(",")).join("\n");
        
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "event_history.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) return <div>Loading events...</div>;
  if (error) return <div className="text-red-500">Error: {error}</div>;

  return (
    <div className="p-4" aria-label="Event History Section">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold">Event History</h2>
        <button 
          onClick={exportCSV} 
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 focus:ring-2 focus:ring-blue-300"
          aria-label="Export to CSV"
        >
          Export CSV
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full bg-white border border-gray-200" aria-label="Contract Events Table">
          <thead>
            <tr className="bg-gray-100">
              <th className="py-2 px-4 border-b text-left">Type</th>
              <th className="py-2 px-4 border-b text-left">Timestamp</th>
              <th className="py-2 px-4 border-b text-left">Subscriber</th>
              <th className="py-2 px-4 border-b text-left">Amount</th>
            </tr>
          </thead>
          <tbody>
            {paginatedEvents.map(event => {
              const colorClass = EVENT_COLORS[event.type] || "bg-gray-100 text-gray-800";
              return (
                <tr key={event.id} className="hover:bg-gray-50 focus-within:bg-gray-50" tabIndex={0}>
                  <td className="py-2 px-4 border-b">
                    <span className={`px-2 py-1 rounded text-sm font-medium ${colorClass}`}>
                      {event.type}
                    </span>
                  </td>
                  <td className="py-2 px-4 border-b">{new Date(event.timestamp).toLocaleString()}</td>
                  <td className="py-2 px-4 border-b font-mono text-sm">{event.subscriber}</td>
                  <td className="py-2 px-4 border-b">{event.amount}</td>
                </tr>
              );
            })}
            {paginatedEvents.length === 0 && (
              <tr>
                <td colSpan={4} className="py-4 text-center text-gray-500">No events found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex justify-between items-center mt-4">
          <button 
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50"
            aria-label="Previous Page"
          >
            Previous
          </button>
          <span>Page {currentPage} of {totalPages}</span>
          <button 
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50"
            aria-label="Next Page"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};
