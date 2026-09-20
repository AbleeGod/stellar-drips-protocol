import React, { useEffect, useState } from "react";
import { fetchContractEvents } from "../lib/transaction_builder";

type EventRecord = {
  id: string;
  type: string;
  timestamp: number; // Unix epoch seconds
  subscriber: string;
  amount: string;
};

const PAGE_SIZE = 10;

const typeColor = (type: string) => {
  switch (type) {
    case "created":
      return "text-green-600";
    case "renewed":
      return "text-blue-600";
    case "cancelled":
      return "text-red-600";
    case "expired":
      return "text-amber-600";
    default:
      return "text-gray-600";
  }
};

export const EventHistory: React.FC = () => {
  const contractId = process.env.NEXT_PUBLIC_CONTRACT_ID ?? "";
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(0);

  // -------------------------------------------------------------------------
  // Fetch events from RPC
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!contractId) {
      setError("Contract ID not configured.");
      setLoading(false);
      return;
    }

    const load = async () => {
      try {
        const rpcResponse: any = await fetchContractEvents(contractId);
        // The RPC response contains a `records` array. Each record's `event` field holds
        // the raw event data emitted by the contract.
        const parsed: EventRecord[] = (rpcResponse?.records ?? []).map(
          (rec: any, idx: number) => {
            const ev = rec?.event ?? {};
            // The contract's Rust events are serialized as JSON strings in the `value` field.
            // Attempt to parse; fall back to empty values if parsing fails.
            let payload: any = {};
            try {
              payload = JSON.parse(ev?.value ?? "{}");
            } catch {
              // ignore parse errors
            }

            return {
              id: rec.id ?? `${idx}-${rec?.ledger}`,
              type: payload?.event_type ?? "unknown",
              timestamp: Number(rec?.timestamp) || 0,
              subscriber: payload?.subscriber ?? "—",
              amount: payload?.amount ?? "0",
            };
          }
        );
        setEvents(parsed);
      } catch (e: any) {
        console.error(e);
        setError(e?.message ?? "Failed to fetch events.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [contractId]);

  // -------------------------------------------------------------------------
  // Pagination helpers
  // -------------------------------------------------------------------------
  const pageCount = Math.ceil(events.length / PAGE_SIZE);
  const pagedEvents = events.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const goPrev = () => setPage((p) => Math.max(p - 1, 0));
  const goNext = () => setPage((p) => Math.min(p + 1, pageCount - 1));

  // -------------------------------------------------------------------------
  // CSV Export
  // -------------------------------------------------------------------------
  const exportCsv = () => {
    const header = ["Event Type", "Timestamp", "Subscriber", "Amount"];
    const rows = events.map((e) => [
      e.type,
      new Date(e.timestamp * 1000).toISOString(),
      e.subscriber,
      e.amount,
    ]);
    const csvContent =
      [header, ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\r\n") + "\r\n";

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `events_${contractId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  if (loading) {
    return <p className="text-center py-4">Loading event history…</p>;
  }

  if (error) {
    return (
      <p role="alert" className="text-center text-red-600 py-4">
        {error}
      </p>
    );
  }

  return (
    <section aria-labelledby="event-history-heading" className="p-4">
      <h2 id="event-history-heading" className="text-xl font-semibold mb-4">
        Event History
      </h2>

      <div className="flex justify-between items-center mb-2">
        <button
          onClick={exportCsv}
          className="px-3 py-1 bg-indigo-600 text-white rounded hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          Export CSV
        </button>
        <div className="flex items-center space-x-2">
          <button
            onClick={goPrev}
            disabled={page === 0}
            aria-label="Previous page"
            className="px-2 py-1 bg-gray-200 rounded disabled:opacity-50"
          >
            ◀
          </button>
          <span aria-live="polite">
            Page {page + 1} of {pageCount}
          </span>
          <button
            onClick={goNext}
            disabled={page >= pageCount - 1}
            aria-label="Next page"
            className="px-2 py-1 bg-gray-200 rounded disabled:opacity-50"
          >
            ▶
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table
          className="min-w-full border border-gray-200"
          aria-label="Event history table"
        >
          <thead className="bg-gray-100">
            <tr>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Timestamp</th>
              <th className="px-3 py-2 text-left">Subscriber</th>
              <th className="px-3 py-2 text-left">Amount</th>
            </tr>
          </thead>
          <tbody>
            {pagedEvents.map((ev) => (
              <tr key={ev.id} className="border-t border-gray-200">
                <td className={`px-3 py-2 ${typeColor(ev.type)}`}>
                  {ev.type}
                </td>
                <td className="px-3 py-2">
                  {ev.timestamp
                    ? new Date(ev.timestamp * 1000).toLocaleString()
                    : "—"}
                </td>
                <td className="px-3 py-2 break-all">{ev.subscriber}</td>
                <td className="px-3 py-2">{ev.amount}</td>
              </tr>
            ))}
            {pagedEvents.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="px-3 py-2 text-center text-gray-500"
                >
                  No events found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
