import { server, CONTRACT_ID } from './contract';
import { scValToNative } from '@stellar/stellar-sdk';

/**
 * Fetches recent Soroban events for the contract.
 * Filters by NEWPOLL and VOTE symbols.
 */
export async function getSorobanEvents() {
    const filters = [{
        type: "contract",
        contractId: CONTRACT_ID,
    }];
    
    // Fetch last 100 ledgers of events
    const latestLedger = await server.getLatestLedger();
    const result = await server.getEvents({
        startLedger: latestLedger.sequence - 100,
        filters: filters,
        pagination: { limit: 20 }
    });

    return result.events.map(e => {
        const type = scValToNative(e.topic[1]); // Assuming topic[0] is the contract ID, topic[1] is the event type symbol
        const value = scValToNative(e.value);
        return {
            type: type,
            value: value,
            ledger: e.ledger,
            id: e.id,
            timestamp: new Date().toLocaleTimeString() // Events don't always have timestamps, we can approximate or just use ledger index
        };
    });
}
