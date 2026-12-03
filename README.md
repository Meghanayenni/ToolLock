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

### Simulating a rug pull

To simulate a rug pull by hand, create the empty file `servers/.rugpull` and run
`python -m core.list_tools` again: only the weather tool's `def_hash` changes.
Delete the file to go back to the clean version.

All "malicious" behaviour in the demo servers is fake: they never read real files
and never send anything over the network.
