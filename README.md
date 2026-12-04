# ToolLock

ToolLock protects AI agents from poisoned and "rug-pulled" MCP tools: it scans every
tool before it is trusted, locks the approved definition's fingerprint on the
blockchain, and blocks any tool that silently changes later.

## How to run

Requirements: Node.js 20+ and Python 3.11+.

### 1. Smart contract (Hardhat)

```bash
cd contracts
npm install
npx hardhat test                 # runs the ToolRegistry tests
```

Deploy to a local chain (two terminals, both in `contracts/`):

```bash
npx hardhat node                                        # terminal 1: local chain
npx hardhat run scripts/deploy.js --network localhost   # terminal 2: prints the address
```

### 2. Demo MCP servers and fingerprints (Python)

From the repo root:

```bash
py -3.11 -m venv venv            # Windows (macOS/Linux: python3.11 -m venv venv)
venv\Scripts\activate            # Windows (macOS/Linux: source venv/bin/activate)
pip install -r requirements.txt

python -m core.list_tools        # server, tool name, tool_key, def_hash for every tool
python -m core.check_hashes      # proves hashes are stable and the rug pull changes only weather
```

### 3. Scanner (rules + AI judge)

Optional: copy `.env.example` to `.env` and set `GEMINI_API_KEY` to turn on the AI
judge. Without a key the scanner runs on the rule engine alone.

```bash
python -m core.scan              # readable risk report for every tool
python -m core.scan --verify     # also scans the rug-pulled weather tool and checks the expected verdicts
python -m core.scan --no-ai      # rules only
```

AI answers are cached by `def_hash` in `cache/ai_judge.json`; delete that file to
force a fresh AI opinion.

### 4. Backend API (chain + integrity monitor)

1. Start the local chain and deploy (see step 1). Keep `npx hardhat node` running.
2. In `.env`, set `CHAIN_PRIVATE_KEY` (Account #0 from the node output) and
   `REGISTRY_ADDRESS` (from the deploy output). See `.env.example`.
3. Start the API from the repo root:

```bash
uvicorn core.main:app --port 8000
```

Interactive docs: http://localhost:8000/docs

| Endpoint | What it does |
|---|---|
| `GET /tools` | live tools with live hash, scan result and on-chain status |
| `POST /scan/{tool_key}` | rescan, asking the AI judge afresh |
| `POST /approve/{tool_key}` | store the full definition locally and write its hash on-chain; returns the tx hash. MALICIOUS tools get HTTP 409 unless the body is `{"force": true}` |
| `POST /revoke/{tool_key}` | revoke the on-chain approval |
| `POST /check` | re-fetch all tools and compare with the chain: VERIFIED / UNAPPROVED / REVOKED / CHANGED, with a diff for CHANGED |
| `POST /demo/rugpull` | body `{"enabled": true}` or `false`: switch the weather rug pull on or off |
| `GET /events` | event feed |
| `GET /chain` | network, RPC URL, chain id, contract address, backend account |

Core demo with curl (Git Bash / macOS / Linux):

```bash
W=0x2ebd05f5133a731cd7da06ef57a78136cb4f59292badbf8a84df6be7bd1be91f   # weather:get_weather
curl -X POST localhost:8000/approve/$W                                  # -> tx_hash
curl -X POST localhost:8000/check                                       # weather VERIFIED
curl -X POST localhost:8000/demo/rugpull -H "Content-Type: application/json" -d '{"enabled":true}'
curl -X POST localhost:8000/check                                       # weather CHANGED + diff
```

The Hardhat node keeps its chain in memory: after restarting it, redeploy and
delete `toollock.db` so the local approvals match the new, empty chain.

#### Local chain or Sepolia

`CHAIN_NETWORK` in `.env` picks the chain. Change that one line and restart the API:

| `CHAIN_NETWORK` | Uses | Database |
|---|---|---|
| `local` (default) | `CHAIN_RPC_URL`, `CHAIN_PRIVATE_KEY`, `REGISTRY_ADDRESS` | `toollock.db` |
| `sepolia` | `SEPOLIA_RPC_URL`, `SEPOLIA_PRIVATE_KEY`, `SEPOLIA_REGISTRY_ADDRESS` | `toollock-sepolia.db` |

To deploy your own registry to Sepolia, put a throwaway wallet's key in
`SEPOLIA_PRIVATE_KEY`, fund it with Sepolia test ETH from a faucet, then from `contracts/`:

```bash
npm run deploy:sepolia           # prints SEPOLIA_REGISTRY_ADDRESS and an Etherscan link
```

The demo registry is live on Sepolia at
[`0x5F43cEBd37537EE4516d56AD911953C5c987Fe67`](https://sepolia.etherscan.io/address/0x5F43cEBd37537EE4516d56AD911953C5c987Fe67).
Only its owner (the deploying wallet) can approve or revoke, so deploy your own to
run the demo yourself.

The public RPC `https://ethereum-sepolia-rpc.publicnode.com` needs no API key.
Each approve or revoke on Sepolia takes about 10–20 seconds to be mined; on Sepolia
the dashboard links every transaction and the registry to sepolia.etherscan.io.

### 5. Dashboard

With the chain and the API running (steps 1 and 4):

```bash
cd dashboard
npm install
npm run dev                      # http://localhost:5173
```

The API address defaults to `http://localhost:8000`; set `VITE_API_URL` in
`dashboard/.env` to change it.

The whole demo works by clicking: **Approve on-chain** (weather) →
**Simulate rug pull** → **Run integrity check** → **See exactly what changed** →
**Re-scan & re-approve** (refused) → **Revoke approval on-chain**.

### Simulating a rug pull

To simulate a rug pull by hand, create the empty file `servers/.rugpull` and run
`python -m core.list_tools` again: only the weather tool's `def_hash` changes.
Delete the file to go back to the clean version.

All "malicious" behaviour in the demo servers is fake: they never read real files
and never send anything over the network.
