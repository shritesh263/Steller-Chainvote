import './style.css';
import { 
    getStats, 
    getPollCount, 
    getPoll, 
    prepareSorobanTx, 
    submitTx,
    CONTRACT_ID,
    RPC_URL
} from './contract';
import { getSorobanEvents } from './events';
import { 
    Address, 
    nativeToScVal, 
    Networks, 
    xdr,
    TransactionBuilder
} from '@stellar/stellar-sdk';
import freighter from '@stellar/freighter-api';
import albedo from '@albedo-link/intent/lib/albedo.intent.js';

// Global App State
let pk = null;
let activeWalletName = null;
let feedInterval;
let wasmExports = null;

const state = {
    totalPolls: 0,
    totalVotes: 0,
    users: 0
};

// --- Initialization ---

async function initWasm() {
    try {
        const response = await fetch('/wasm_utils.wasm');
        if (!response.ok) throw new Error("WASM not found");
        const buffer = await response.arrayBuffer();
        const obj = await WebAssembly.instantiate(buffer);
        wasmExports = obj.instance.exports;
        console.log("[ChainVote] WASM initialized");
    } catch (e) {
        console.error("WASM load error:", e);
    }
}

window.addEventListener('load', async () => {
    await initWasm();
    await refreshStats();
    await refreshPolls();
    
    const session = JSON.parse(localStorage.getItem("chainvote_session"));
    if (session && session.connected) {
        connectWallet(session.wallet);
    }
});

// --- UI Logic ---

function showToast(msg, color, actionHtml = "") {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.style.borderLeftColor = color;
    
    let icon = "ph-info";
    if (color === "#ef4444") icon = "ph-warning-circle";
    else if (color === "#a855f7") icon = "ph-globe-hemisphere-west";
    else if (color === "#f97316") icon = "ph-shield-warning";

    toast.innerHTML = `
        <i class="ph ${icon}" style="font-size: 24px; color: ${color};"></i>
        <div>
            <div style="font-weight: 500;">${msg}</div>
            ${actionHtml ? `<div style="margin-top:6px">${actionHtml}</div>` : ''}
        </div>
        <button class="toast-close">&times;</button>
    `;
    toast.querySelector('.toast-close').onclick = () => toast.remove();

    document.getElementById("toast-container").appendChild(toast);
    setTimeout(() => { if (toast.parentElement) toast.remove() }, 6000);
}

function txStatus(state, hash = "") {
    const bar = document.getElementById("tx-status");
    bar.classList.add("visible");

    if (state === "signing") {
        bar.style.borderLeft = "4px solid #f59e0b";
        bar.innerHTML = "<i class=\"ph ph-signature\" style=\"font-size: 1.25rem; color:#f59e0b;\"></i> Awaiting Signature in Wallet...";
    } else if (state === "submitting") {
        bar.style.borderLeft = "4px solid #3b82f6";
        bar.innerHTML = "<i class=\"ph ph-spinner-gap\" style=\"font-size: 1.25rem; color:#3b82f6; animation: spin 1s infinite linear;\"></i> Broadcasting to Stellar Testnet...";
    } else if (state === "success") {
        bar.style.borderLeft = "4px solid #22c55e";
        bar.innerHTML = `<i class="ph-fill ph-check-circle" style="font-size: 1.25rem; color:#22c55e;"></i> Success! <a href="https://stellar.expert/explorer/testnet/tx/${hash}" target="_blank">View Explorer <i class="ph ph-arrow-up-right"></i></a>`;
        setTimeout(() => bar.classList.remove("visible"), 10000);
    } else if (state === "failed") {
        bar.style.borderLeft = "4px solid #ef4444";
        bar.innerHTML = `<i class="ph-fill ph-warning-circle" style="font-size: 1.25rem; color:#ef4444;"></i> Failed: ${hash}`;
        setTimeout(() => bar.classList.remove("visible"), 10000);
    }
}

// --- Data Fetching ---

async function refreshStats() {
    try {
        const stats = await getStats();
        state.totalPolls = Number(stats.total_polls);
        state.totalVotes = Number(stats.total_votes);
        updateUIStats();
    } catch (e) {
        console.warn("Could not fetch stats, contract may be uninitialized:", e.message);
    }
}

async function refreshPolls() {
    const pollsGrid = document.getElementById("polls");
    pollsGrid.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:2rem; color:#a1a1aa;"><i class="ph ph-spinner-gap" style="animation: spin 1s infinite linear;"></i> Loading Polls...</div>`;
    
    try {
        const count = await getPollCount();
        if (count === 0) {
            pollsGrid.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:2rem; color:#a1a1aa;">No polls found on blockchain.</div>`;
            return;
        }

        pollsGrid.innerHTML = "";
        for (let i = 1; i <= count; i++) {
            const poll = await getPoll(i);
            renderPollCard(poll);
        }
    } catch (e) {
        pollsGrid.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:2rem; color:#ef4444;">Error loading polls: ${e.message}</div>`;
    }
}

function updateUIStats() {
    document.getElementById("stat-polls").innerText = state.totalPolls;
    document.getElementById("stat-votes").innerText = state.totalVotes;
    document.getElementById("stat-users").innerText = state.users || "--";

    if (wasmExports && state.totalVotes > 0) {
        const score = wasmExports.calculate_trust_score(state.totalVotes, state.users || 1);
        document.getElementById("stat-trust").innerText = score + "%";
    }
}

function renderPollCard(poll) {
    const pollsGrid = document.getElementById("polls");
    const total = Number(poll.votes_a) + Number(poll.votes_b);
    const percA = total === 0 ? 50 : Math.round((Number(poll.votes_a) / total) * 100);
    const isEnded = !poll.is_active || (Date.now() / 1000) > Number(poll.ends_at);

    const card = document.createElement("div");
    card.className = "card poll-card";
    if (isEnded) card.style.opacity = "0.7";

    card.innerHTML = `
        <span class="badge ${isEnded ? 'ended' : ''}">
            <i class="ph-fill ${isEnded ? 'ph-check-circle' : 'ph-clock'}"></i> 
            ${isEnded ? 'Ended' : 'Live Now'}
        </span>
        <h3 class="poll-title">${poll.question}</h3>
        
        <div class="vote-btns">
            <button class="vote-btn-a" ${isEnded ? 'disabled' : ''}>${poll.option_a}</button>
            <button class="vote-btn-b" ${isEnded ? 'disabled' : ''}>${poll.option_b}</button>
        </div>
        
        <div class="progress-bar-wrap">
            <div class="progress-bar"><div style="width: ${percA}%"></div></div>
            <div class="poll-footer">
                <span>${percA}% - ${poll.option_a}</span>
                <span><i class="ph-fill ph-users"></i> ${total} votes</span>
            </div>
        </div>
    `;

    card.querySelector('.vote-btn-a').onclick = () => voteOnChain(poll.id, 'A');
    card.querySelector('.vote-btn-b').onclick = () => voteOnChain(poll.id, 'B');

    pollsGrid.appendChild(card);
}

// --- Wallet Integration ---

async function connectWallet(walletType) {
    activeWalletName = walletType;
    try {
        if (walletType === 'freighter') {
            const isConnected = await freighter.isConnected();
            if (!isConnected) throw new Error("Freighter not detected");
            const address = await freighter.getAddress();
            pk = address;
        } else if (walletType === 'albedo') {
            const res = await albedo.publicKey({ token: 'chainvote' });
            pk = res.pubkey;
        }

        localStorage.setItem("chainvote_session", JSON.stringify({ publicKey: pk, connected: true, wallet: walletType }));
        updateUIOnConnect(walletType);
        startFeed();
    } catch (err) {
        showToast("Connection Error: " + err.message, "#ef4444");
    }
}

function updateUIOnConnect(walletType) {
    document.getElementById("connect-btn").style.display = 'none';
    document.getElementById("connect-albedo-btn").style.display = 'none';

    const actBtn = walletType === 'freighter' ? document.getElementById("connect-btn") : document.getElementById("connect-albedo-btn");
    actBtn.style.display = 'inline-flex';
    actBtn.innerHTML = `<i class="ph-fill ph-check-circle" style="color:#4ade80"></i> ${pk.substring(0, 4)}...${pk.slice(-4)}`;
    actBtn.style.background = "rgba(124,58,237,0.2)";
    
    document.getElementById("wallet-dashboard-card").style.display = 'block';
    fetchBalance();
}

async function fetchBalance() {
    if (!pk) return;
    const balEl = document.getElementById("wallet-balance");
    balEl.innerText = "...";
    try {
        const res = await fetch(`https://horizon-testnet.stellar.org/accounts/${pk}`);
        const data = await res.json();
        const native = data.balances.find(b => b.asset_type === "native");
        balEl.innerText = native ? parseFloat(native.balance).toFixed(2) : "0.00";
    } catch(err) {
        balEl.innerText = "0.00";
    }
}

// --- Blockchain Transactions ---

async function voteOnChain(id, choice) {
    if (!pk) return showToast("Please connect your wallet first.", "#ef4444");
    txStatus("signing");

    try {
        const args = [
            new Address(pk).toScVal(),
            nativeToScVal(id, { type: "u64" }),
            nativeToScVal(choice, { type: "symbol" })
        ];

        const preparedTx = await prepareSorobanTx(pk, "vote", ...args);
        let signedXdr;

        if (activeWalletName === 'freighter') {
            signedXdr = await freighter.signTransaction(preparedTx.toXDR(), { network: "TESTNET" });
        } else {
            const res = await albedo.tx({ xdr: preparedTx.toXDR(), network: "testnet" });
            signedXdr = res.signed_envelope_xdr;
        }

        txStatus("submitting");
        const hash = await submitTx(TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET));
        txStatus("success", hash);
        
        setTimeout(() => { refreshStats(); refreshPolls(); }, 5000);
    } catch (err) {
        txStatus("failed", err.message);
    }
}

async function createPoll(e) {
    e.preventDefault();
    if (!pk) return showToast("Please connect your wallet first.", "#ef4444");

    const q = document.getElementById("q").value;
    const a = document.getElementById("a").value;
    const b = document.getElementById("b").value;
    const h = document.getElementById("h").value;

    txStatus("signing");

    try {
        const args = [
            new Address(pk).toScVal(),
            nativeToScVal(q, { type: "string" }),
            nativeToScVal(a, { type: "string" }),
            nativeToScVal(b, { type: "string" }),
            nativeToScVal(Number(h), { type: "u64" })
        ];

        const preparedTx = await prepareSorobanTx(pk, "create_poll", ...args);
        let signedXdr;

        if (activeWalletName === 'freighter') {
            signedXdr = await freighter.signTransaction(preparedTx.toXDR(), { network: "TESTNET" });
        } else {
            const res = await albedo.tx({ xdr: preparedTx.toXDR(), network: "testnet" });
            signedXdr = res.signed_envelope_xdr;
        }

        txStatus("submitting");
        const hash = await submitTx(TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET));
        txStatus("success", hash);
        
        e.target.reset();
        setTimeout(() => { refreshStats(); refreshPolls(); }, 5000);
    } catch (err) {
        txStatus("failed", err.message);
    }
}

// --- Activity Feed ---

async function startFeed() {
    if (!pk) return;
    if (feedInterval) clearInterval(feedInterval);

    const feed = document.getElementById("feed");
    feed.innerHTML = `<div style="padding: 1rem; color: #4ade80; text-align: center;"><i class="ph ph-spinner-gap" style="animation: spin 1s infinite linear;"></i> Connecting to Soroban Events...</div>`;

    const fetchFn = async () => {
        try {
            const events = await getSorobanEvents();
            feed.innerHTML = "";
            if (events.length === 0) {
                feed.innerHTML = `<div style="padding: 1rem; color: #a1a1aa; text-align: center;">No recent on-chain events.</div>`;
                return;
            }

            events.forEach(e => {
                const isNew = e.type === "NEWPOLL";
                const color = isNew ? "#60a5fa" : "#4ade80";
                const icon = isNew ? "ph-list-bullets" : "ph-check-square-offset";

                feed.innerHTML += `
                    <div class="event-item" style="border-left-color: ${color}">
                        <div class="event-icon" style="color:${color}"><i class="ph-fill ${icon}"></i></div>
                        <div class="event-content">
                            <span style="font-weight: 600; font-size: 0.8rem; letter-spacing: 0.5px; color:${color};">${e.type}</span>
                            <span style="color: white; font-family: monospace;">Poll ID: ${e.value}</span>
                            <span class="event-time">${e.timestamp}</span>
                        </div>
                    </div>`;
            });
        } catch (e) {
            console.error("Event fetch failed", e);
        }
    };

    fetchFn();
    feedInterval = setInterval(fetchFn, 15000);
}

// Expose functions to window for HTML onclick handlers
window.connectWallet = connectWallet;
window.createPoll = createPoll;
window.voteOnChain = voteOnChain;
window.fetchBalance = fetchBalance;
