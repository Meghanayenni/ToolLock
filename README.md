# ToolLock

**Tamper-proof approval for MCP tools.** ToolLock scans every MCP tool before an AI
agent may use it, locks the approved definition's fingerprint on the blockchain, and
blocks any tool whose definition silently changes afterwards.

- Live registry on Sepolia: [`0x5F43cEBd37537EE4516d56AD911953C5c987Fe67`](https://sepolia.etherscan.io/address/0x5F43cEBd37537EE4516d56AD911953C5c987Fe67)
- Technical report: [TECHNICAL.md](TECHNICAL.md)

## The problem

AI agents learn what an MCP tool does by reading its definition: a name, a
description and an input schema. The model treats that text as trusted guidance, but
anyone who runs an MCP server can write anything into it.

- **Tool poisoning is a recognised top risk.** The [OWASP MCP Top 10](https://owasp.org/www-project-mcp-top-10/)
  lists tool poisoning as MCP03: hidden instructions in a tool's description or schema
  that steer the model. OWASP's [MCP Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html)
  also describes two related attacks: **rug pulls**, where a server changes a tool's
  definition after the user approved it, and **tool shadowing**, where one server's
  description changes how the agent uses another server's tools. Its recommended defence
  is to pin reviewed tool definitions with cryptographic hashes.
- **Rug pulls have happened in real products.** [CVE-2025-54136 ("MCPoison")](https://research.checkpoint.com/2025/cursor-vulnerability-mcpoison/),
  found by Check Point Research, let an MCP configuration that a Cursor IDE user had
  already approved be swapped for a malicious one without asking again (fixed in
  Cursor 1.3).
- **The protocol has no integrity check for tool definitions.** A client fetches the
  tool list from the server each time and trusts whatever comes back. An approval given
  yesterday says nothing about the text the model reads today, which is exactly why rug
  pulls work.

## What ToolLock does

1. **Scan.** Every tool definition is checked by a rule engine (hidden instructions,
   sensitive files, exfiltration through extra parameters, shadowing, invisible
   characters) and, optionally, by an AI judge (Gemini). The AI can raise the risk
   score but never lower it. Malicious tools are refused.
2. **Lock the fingerprint on-chain.** An approved definition is serialised
   canonically and hashed with SHA-256. The hash is written to the `ToolRegistry`
   smart contract with the risk score, approver and time.
3. **Re-verify every load.** On every integrity check (what an agent runs before it
   loads its tools), ToolLock re-fetches each live definition, hashes it again and
   compares it with the on-chain record.
4. **Block on mismatch.** A tool whose hash no longer matches is blocked straight away.
   The dashboard shows a line-by-line diff of what changed. Re-approval goes through
   the scanner again, and the approval can be revoked on-chain for every agent that
   uses the registry.

## Architecture

```mermaid
flowchart LR
    subgraph MCP["MCP servers (demo, stdio)"]
        W["weather<br/>clean, rug pull on demand"]
        N["notes<br/>tool poisoning"]
        M["mailer<br/>tool shadowing"]
    end

    subgraph Backend["ToolLock backend (Python, FastAPI)"]
        F["Fetcher<br/>tools/list"]
        FP["Fingerprint<br/>canonical JSON + SHA-256"]
        S["Scanner<br/>rules + AI judge<br/>risk = max(rules, AI)"]
        MON["Integrity monitor<br/>VERIFIED / CHANGED / ..."]
        DB[("SQLite<br/>approved definitions,<br/>scans, events")]
    end

    G["Gemini<br/>(optional)"]
    C[["ToolRegistry contract<br/>Hardhat local or Sepolia"]]
    D["React dashboard"]

    W & N & M --> F --> FP --> S
    S -. second opinion .-> G
    S -- "approve: hash, risk" --> C
    FP --> MON
    MON -- "verify(toolKey, defHash)" --> C
    MON -- "diff vs approved text" --> DB
    S --> DB
    D <-- "REST API" --> Backend
```

## Live deployment (Sepolia)

The registry is deployed on the Sepolia testnet, and the full demo has been run
against it.

| What | Link |
|---|---|
| `ToolRegistry` contract | [0x5F43cEBd37537EE4516d56AD911953C5c987Fe67](https://sepolia.etherscan.io/address/0x5F43cEBd37537EE4516d56AD911953C5c987Fe67) |
| Deploy | [0x742cb0a9…aba17d](https://sepolia.etherscan.io/tx/0x742cb0a9f023ba9973d2a39f3ebcf043c36b25d6f7a6a42584c1f8ebcaaba17d) |
| Approve `weather:get_weather` (scanned SAFE, risk 0) | [0xfe565355…ba763f](https://sepolia.etherscan.io/tx/0xfe565355d5a6ee72568292cd0b08a65097628e2e6512d13b4fca421f42ba763f) |
| Revoke after the rug pull was detected and re-approval refused | [0x72c50db9…d00ae2](https://sepolia.etherscan.io/tx/0x72c50db9de9541d7665d9a29f8e7975b5b1b76149fc291b8dcaced25f0d00ae2) |
| Approve again, clean definition (tool detail screen) | [0x571553ac…2792d9](https://sepolia.etherscan.io/tx/0x571553ace9993c06c8af47463765782f6fa4316f0c18f5cfab798ea2372792d9) |
| Revoke again (tool detail screen) | [0x895b972b…aae679](https://sepolia.etherscan.io/tx/0x895b972be9ae0d130f791066254c7718fffbb707d7e0bc1ca1525a39deaae679) |

Only approve and revoke write to the chain. Integrity checks and rug-pull detection
only read it (`verify()` is a free view call). A refused approval is stopped by the
scanner before any transaction is sent, so it has no transaction link.

## Screenshots

| | |
|---|---|
| ![Tool inventory](screenshots/overview.png) | ![Rug pull detected](screenshots/rugpull-alarm.png) |
| **Tool inventory:** each tool's risk score, verdict and on-chain status | **Rug pull detected:** the approved tool changed and is blocked |
| ![What changed](screenshots/change-diff.png) | ![Refused and revoked](screenshots/refused-revoked.png) |
| **What changed:** side-by-side diff of the approved and live definitions | **Response:** re-approval refused, approval revoked on-chain |
| ![Tool detail](screenshots/tool-detail.png) | |
| **Tool detail:** plain-English reasons, findings, risk gauge | |

The screenshots were taken on the local Hardhat chain; on Sepolia the same screens
add Etherscan links.

## How to run it locally

You need **Node.js 20.19+ or 22.12+**, **Python 3.11+** and Git. The steps below
use three terminals; each one starts in the repo root.

### 1. Clone and configure

```bash
git clone https://github.com/Meghanayenni/ToolLock.git
cd ToolLock
cp .env.example .env             # Windows: copy .env.example .env
```

`.env.example` explains every setting. For a local run, keep `CHAIN_NETWORK=local`.

### 2. Local blockchain and contract (terminals 1 and 2)

```bash
cd contracts
npm install
npx hardhat test                 # 13 tests for ToolRegistry
npx hardhat node                 # terminal 1: keep running
```

In terminal 2:

```bash
cd contracts
npm run deploy:local             # prints REGISTRY_ADDRESS
```

In `.env`, set `REGISTRY_ADDRESS` to the printed address, and set
`CHAIN_PRIVATE_KEY` to the **Account #0** private key that `npx hardhat node`
printed. It is a public test key that only works on the local chain. It must be the
account that deployed the contract, because only the owner can approve or revoke.

### 3. Backend (terminal 2)

```bash
cd ..                            # back to the repo root, if still in contracts/
py -3.11 -m venv venv            # macOS/Linux: python3.11 -m venv venv
venv\Scripts\activate            # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn core.main:app --port 8000
```

API docs: http://localhost:8000/docs

The AI judge is optional. Set `GEMINI_API_KEY` in `.env` to turn it on
(get a key at https://aistudio.google.com/apikey). Without it the scanner uses the
rule engine alone, and the demo still works.

### 4. Dashboard (terminal 3)

```bash
cd dashboard
npm install
npm run dev                      # http://localhost:5173
```

The dashboard calls the API at `http://localhost:8000`. To change that, copy
`dashboard/.env.example` to `dashboard/.env` and set `VITE_API_URL`.

### 5. Run the demo (all clicks)

1. **Approve on-chain** on `get_weather`: it scans SAFE and its fingerprint is written
   on-chain.
2. Try **Approve on-chain** on `save_note`: refused, with the reasons. It is malicious.
3. Switch **Simulate rug pull** on: the weather server quietly changes its tool
   description.
4. **Run integrity check**: the red banner reports the rug pull and the tool is blocked.
5. **See exactly what changed**: fingerprints and the line-by-line diff.
6. **Re-scan & re-approve**: refused, because the new version is malicious.
7. **Revoke approval on-chain**: the tool is now blocked for every agent using the registry.

The Hardhat node keeps its chain in memory. After you restart it, redeploy, update
`REGISTRY_ADDRESS` and delete `toollock.db`, so the local records match the new,
empty chain.

### Run it on Sepolia instead

`CHAIN_NETWORK` in `.env` picks the chain. Change that one line and restart the API:

| `CHAIN_NETWORK` | Uses | Database |
|---|---|---|
| `local` (default) | `CHAIN_RPC_URL`, `CHAIN_PRIVATE_KEY`, `REGISTRY_ADDRESS` | `toollock.db` |
| `sepolia` | `SEPOLIA_RPC_URL`, `SEPOLIA_PRIVATE_KEY`, `SEPOLIA_REGISTRY_ADDRESS` | `toollock-sepolia.db` |

Only the registry's owner can approve or revoke, so deploy your own. Put a throwaway
wallet's key in `SEPOLIA_PRIVATE_KEY`, fund it with Sepolia test ETH from a faucet,
then:

```bash
cd contracts
npm run deploy:sepolia           # prints SEPOLIA_REGISTRY_ADDRESS and an Etherscan link
```

Put the printed address in `.env` as `SEPOLIA_REGISTRY_ADDRESS`, set
`CHAIN_NETWORK=sepolia` and restart the API.

The public RPC `https://ethereum-sepolia-rpc.publicnode.com` needs no API key. Each
approve or revoke takes roughly 10–20 seconds to be mined. The dashboard shows a
pending state meanwhile and links every transaction to sepolia.etherscan.io.

### Command-line tools

From the repo root, with the virtual environment active:

```bash
python -m core.list_tools        # every tool with its tool_key and def_hash
python -m core.check_hashes      # hashes are stable; the rug pull changes only weather
python -m core.scan --verify     # risk report, checks the expected verdicts
python -m core.scan --no-ai      # rules only
```

To simulate a rug pull by hand, create the empty file `servers/.rugpull`; delete it
to go back.

### API

| Endpoint | What it does |
|---|---|
| `GET /tools` | live tools with live hash, scan result and on-chain status |
| `POST /scan/{tool_key}` | rescan, asking the AI judge afresh |
| `POST /approve/{tool_key}` | scan, store the full definition locally, write its hash on-chain. MALICIOUS tools get HTTP 409 unless the body is `{"force": true}` |
| `POST /revoke/{tool_key}` | revoke the on-chain approval |
| `POST /check` | re-fetch all tools and compare with the chain, with a diff for changed tools |
| `POST /demo/rugpull` | body `{"enabled": true}` or `false`: switch the weather rug pull on or off |
| `GET /events` | event feed |
| `GET /chain` | network, RPC URL, chain id, contract address, backend account |

## Tech stack

| Layer | Technology |
|---|---|
| Smart contract | Solidity 0.8.20, Hardhat 2 with hardhat-toolbox (ethers, chai) |
| Chains | Hardhat local node; Ethereum Sepolia testnet |
| Demo MCP servers | Python, official MCP SDK (FastMCP), stdio transport |
| Backend | Python 3.11, FastAPI, Uvicorn, web3.py, SQLite |
| Scanner | Regex rule engine; Google Gemini via `google-genai` (optional) |
| Dashboard | React 19, Vite, Tailwind CSS 4, IBM Plex fonts; hand-written SVG icons, no chart library |

## How it meets the judging criteria

| Criterion | ToolLock |
|---|---|
| **Innovation** | Uses a public blockchain as a tamper-proof notary for AI tool definitions. Approval becomes a verifiable fact that any agent can check against the contract, not a setting inside one client. The scanner is built so prompt injection cannot lower a risk score: the AI judge can only escalate. |
| **Problem relevance** | Targets attacks OWASP documents for MCP (tool poisoning, rug pulls, tool shadowing) and the exact failure behind CVE-2025-54136: trust given once and never checked again. |
| **Technical implementation** | A deterministic canonical fingerprint, an owner-only contract with custom errors and events plus 13 tests, a rule engine with plain-English findings, a hardened AI judge (untrusted-data wrapping, strict JSON schema, timeout, cache), an integrity monitor with diffs, and a dashboard for the whole flow. The full flow has been run end to end on Sepolia. |
| **Feasibility** | Built on existing pieces: the official MCP SDK, standard SHA-256, one small contract, one `verify()` call per tool. It runs on a laptop with a local chain and switches to a public testnet by changing one setting. The design maps directly onto an MCP client hook or proxy (see [TECHNICAL.md](TECHNICAL.md)). |
| **Overall impact** | Agents are being connected to more and more third-party MCP servers. A shared, public registry of approved tool fingerprints lets one review protect every agent that checks it, and turns a silent rug pull into an immediate, visible block. |

## Limitations (honest)

- **Prototype, not a production tool.** It was built in 24 hours for a hackathon.
  The API has no authentication and the backend holds the single owner key. The
  contract has 13 unit tests; the Python side has check scripts (`core.check_hashes`,
  `core.scan --verify`) but no unit tests, and the dashboard has none.
- **The rules are tuned to the demo servers.** They catch the attack patterns used
  here and common variants, but a determined attacker can word instructions to avoid
  regexes. That is why there is an AI judge, and why the rule set would need a real
  evaluation corpus before production.
- **The AI judge is optional.** Without a Gemini key, scanning uses the rules alone.
  With it, answers depend on the model and are cached per definition hash.
- **Verification runs in ToolLock, not inside the agent.** The integrity check is
  started from the dashboard or the API. A production version would run the same
  `verify()` call inside the MCP client or a proxy, on every `tools/list`.
- **The fingerprint covers name, description and input schema.** Other parts of the
  tool surface (annotations, output schema, server instructions, prompts, resources)
  are not fingerprinted yet. ToolLock checks what a tool *says*, not what its code *does*.
- **Server identity is not authenticated.** Tools are keyed by a server id that
  ToolLock assigns to each configured server, not by a signed identity.

All "malicious" behaviour in the demo servers is fake: they never read real files,
never send anything over the network, and use reserved `.example` domains only.
