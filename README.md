# ⛓️ ChainVote — Decentralized Polling on Stellar

> Unstoppable, transparent voting secured by the **Stellar Testnet** and **Soroban Smart Contracts**.

<p align="center">
  <img src="./demo/SS-1.png" alt="ChainVote Hero & Dashboard" width="800"/>
</p>

---

## 🌟 Features

| Feature | Description |
|---|---|
| **Multi-Wallet Support** | Connect via **Freighter** (v6.0.1) or **Albedo** wallet extensions |
| **Soroban Smart Contracts** | Core polling logic runs on Stellar's Rust-based Soroban VM |
| **Glassmorphism UI** | Premium dark theme with animated gradients, blobs & custom scrollbars |
| **Real-Time Soroban Events** | Live on-chain activity feed powered by **Soroban RPC Events** (`NEWPOLL`, `VOTE`) |
| **Level 1 Wallet Dashboard** | Check balance, fund via Friendbot, and send XLM directly from the UI |
| **Rust WASM Trust Score** | Browser-loaded WASM module computes a "Trust Score" in Rust |
| **Vite-Powered Frontend** | Modern ES6+ build system with official NPM SDK integration |

---

## 📸 Screenshots

<p align="center">
  <img src="./demo/SS-1.png" alt="Hero & Dashboard" width="700"/>
  <br><em>Hero section with live stats & Trust Score (computed via Rust WASM)</em>
</p>

---

## 🛠 Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://www.rust-lang.org/) — with `wasm32-unknown-unknown` target
- [Stellar CLI](https://developers.stellar.org/docs/tools/developer-tools/stellar-cli)
- [Freighter Wallet Extension](https://freighter.app)

---

## 🚀 Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/shritesh263/Stellar-Wallet-Connect.git
cd Stellar-Wallet-Connect
npm install
```

### 2. Deploy the Smart Contract

```bash
cd contract
# Generate & fund keypair
stellar keys generate alice
stellar keys fund alice --network testnet

# Build & deploy
bash deploy.sh
```

### 3. Configure Frontend

Update the `CONTRACT_ID` in `src/contract.js` with the one generated in `contract/contract_id.txt`.

```javascript
// src/contract.js
export const CONTRACT_ID = "CXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX";
```

### 4. Run Development Server

```bash
npm run dev
```

Open [`http://localhost:3000`](http://localhost:3000) to view the dApp.

---

## 📁 Project Structure

```
.
├── src/                    # Source code (Vite Entry)
│   ├── main.js             # UI Logic & Wallet Handler
│   ├── contract.js         # Soroban RPC operations
│   ├── events.js           # Soroban Event listener
│   └── style.css           # Dark glassmorphism stylesheet
├── public/                 # Static assets
│   └── wasm_utils.wasm     # Compiled Rust WASM calculator
├── index.html              # Main application markup
├── package.json            # NPM dependencies (@stellar/stellar-sdk, etc.)
├── vite.config.js          # Vite configuration with Node polyfills
│
├── demo/                   # Screenshots & demo video
│
├── contract/               # Soroban smart contract (Rust)
│   ├── src/lib.rs          # Core contract: initialize, create_poll, vote
│   ├── deploy.sh           # Automated deploy script
│   └── test_output.txt     # Saved test run output
│
└── wasm_utils/             # Rust WASM utility library
```

---

## 🧪 Smart Contract Integration

This version of ChainVote uses the **official `@stellar/stellar-sdk`** from NPM for robust Soroban integration:

- **View Methods**: `get_stats`, `get_poll_count`, and `get_poll` are called via `simulateTransaction` to fetch real-time state without cost.
- **On-Chain Events**: Uses Soroban RPC `getEvents` to track poll creation and votes, replacing generic Horizon effects with specific contract activity.
- **Wallet Auth**: Integrates `freighter.signTransaction` for secure, authorized contract interactions.

---

## ✅ Level 2 Deliverables Checklist

- [x] **Full SDK Integration** — Official `@stellar/stellar-sdk` NPM package used.
- [x] **Real-time Event Feed** — Soroban RPC events integrated.
- [x] **Dynamic Poll Rendering** — Polls fetched directly from blockchain storage.
- [x] **Modern Build Stack** — Vite, ESModules, and Node polyfills.
- [x] **6 Rust tests passing** — Verified contract logic.

---

## 🔧 Tech Stack

| Layer | Technology |
|---|---|
| Smart Contract | Rust · Soroban SDK |
| Frontend | Vite · ESModules · Vanilla CSS |
| Blockchain | Stellar Testnet · Soroban RPC |
| Wallets | @stellar/freighter-api v6.0.1 · Albedo |
| SDK | @stellar/stellar-sdk v11.3.0 |

---

<p align="center">
  <strong>⛓️ Built exclusively on Soroban · Stellar Testnet</strong><br>
  <sub>© 2026 ChainVote Protocol</sub>
</p>
