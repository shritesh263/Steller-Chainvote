import { 
    SorobanRpc, 
    Contract, 
    TransactionBuilder, 
    Networks, 
    Address, 
    ScInt, 
    scValToNative, 
    nativeToScVal,
    xdr
} from '@stellar/stellar-sdk';

export const CONTRACT_ID = "CXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX";
export const RPC_URL = "https://soroban-testnet.stellar.org:443";
export const NETWORK_PASSPHRASE = Networks.TESTNET;

const server = new SorobanRpc.Server(RPC_URL);

/**
 * Fetches aggregate stats from the contract.
 */
export async function getStats() {
    const contract = new Contract(CONTRACT_ID);
    const op = contract.call("get_stats");
    
    // Simulate to get the return value without a transaction
    // Note: In a real app, you'd use a dedicated read-only account or some provider
    // For simplicity, we use a dummy simulation if needed, but get_stats is a view.
    const result = await server.simulateTransaction(
        new TransactionBuilder(new SorobanRpc.Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
            fee: "100",
            networkPassphrase: NETWORK_PASSPHRASE
        }).addOperation(op).setTimeout(30).build()
    );

    if (SorobanRpc.Api.isSimulationSuccess(result)) {
        return scValToNative(result.result.retval);
    }
    throw new Error("Failed to fetch statistics from contract");
}

/**
 * Fetches the total number of polls.
 */
export async function getPollCount() {
    const contract = new Contract(CONTRACT_ID);
    const result = await server.simulateTransaction(
        new TransactionBuilder(new SorobanRpc.Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
            fee: "100",
            networkPassphrase: NETWORK_PASSPHRASE
        }).addOperation(contract.call("get_poll_count")).setTimeout(30).build()
    );

    if (SorobanRpc.Api.isSimulationSuccess(result)) {
        return scValToNative(result.result.retval);
    }
    return 0;
}

/**
 * Fetches a specific poll by ID.
 */
export async function getPoll(pollId) {
    const contract = new Contract(CONTRACT_ID);
    const result = await server.simulateTransaction(
        new TransactionBuilder(new SorobanRpc.Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
            fee: "100",
            networkPassphrase: NETWORK_PASSPHRASE
        }).addOperation(contract.call("get_poll", nativeToScVal(pollId, { type: "u64" }))).setTimeout(30).build()
    );

    if (SorobanRpc.Api.isSimulationSuccess(result)) {
        return scValToNative(result.result.retval);
    }
    throw new Error(`Poll ${pollId} not found`);
}

/**
 * Prepares a transaction for Soroban.
 */
export async function prepareSorobanTx(publicKey, contractMethod, ...args) {
    const contract = new Contract(CONTRACT_ID);
    const account = await server.getAccount(publicKey);
    
    const tx = new TransactionBuilder(account, {
        fee: "1000",
        networkPassphrase: NETWORK_PASSPHRASE
    })
    .addOperation(contract.call(contractMethod, ...args))
    .setTimeout(30)
    .build();

    return await server.prepareTransaction(tx);
}

/**
 * Submits a signed transaction.
 */
export async function submitTx(signedTx) {
    const sendResponse = await server.sendTransaction(signedTx);
    if (sendResponse.status !== "PENDING") {
        throw new Error("Transaction submission failed");
    }
    return sendResponse.hash;
}

export { server };
