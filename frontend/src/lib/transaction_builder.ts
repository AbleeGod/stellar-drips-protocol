import SorobanRpc from "soroban-client";
import { HORIZON_URL, START_LEDGER } from "../constants/network";

/**
 * Existing transaction building helpers...
 * (Assumed to be present in this file)
 */

/**
 * Fetches all events emitted by a given Soroban contract.
 *
 * @param contractId - The Soroban contract ID (e.g. `C...`).
 * @returns A promise that resolves to the raw RPC response containing the events.
 *
 * The function uses the public Horizon RPC endpoint defined in `constants/network.ts`.
 * It starts from `START_LEDGER` (the ledger from which the protocol was deployed) and
 * filters for events whose `contractId` matches the supplied `contractId`.
 *
 * The returned object follows the shape described in the Stellar RPC `getEvents` docs:
 * https://developers.stellar.org/docs/data/rpc/api-reference/methods/getEvents
 */
export async function fetchContractEvents(contractId: string) {
  const server = new SorobanRpc.Server(HORIZON_URL);
  // The RPC method returns a paginated response; for simplicity we request the first page.
  // Callers can handle pagination if needed.
  const response = await server.getEvents({
    startLedger: START_LEDGER,
    filters: [{ type: "contract", contractIds: [contractId] }],
  });
  return response;
}
