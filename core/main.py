"""ToolLock API (SPEC section 10).

Run:  uvicorn core.main:app --port 8000

Endpoints are plain (sync) functions: FastAPI runs them in a worker thread, and
each MCP fetch starts its own event loop there. This avoids the Windows issue
where uvicorn's event loop cannot start subprocesses.
"""

import os
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from core import chain, db, monitor
from core.fetcher import SERVERS_DIR, fetch_all_sync
from core.fingerprint import fingerprint
from core.scanner import scan_tool

RUGPULL_FLAG = SERVERS_DIR / ".rugpull"
# Starting the 3 MCP servers takes a few seconds, so a fetch is reused for a few
# seconds by the calls that follow an action (e.g. /tools right after /check).
# /check always fetches fresh, and toggling the rug pull clears the cache.
FETCH_CACHE_SECONDS = 5.0
DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="ToolLock API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS).split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(chain.ChainError)
def chain_error_handler(_request: Request, exc: chain.ChainError):
    return JSONResponse(status_code=503, content={"detail": f"blockchain unavailable: {exc}"})


class ApproveRequest(BaseModel):
    force: bool = False


class RugpullRequest(BaseModel):
    enabled: bool


# --- helpers ---------------------------------------------------------------

def normalize_key(tool_key: str) -> str:
    key = tool_key.lower().strip()
    return key if key.startswith("0x") else "0x" + key


_fetch_lock = threading.Lock()
_fetch_cache: dict = {"at": 0.0, "value": None}


def live_tools(fresh: bool = False) -> tuple[list[dict], dict[str, str]]:
    """Fingerprinted live tools. Reuses a fetch younger than FETCH_CACHE_SECONDS unless fresh=True."""
    with _fetch_lock:
        age = time.monotonic() - _fetch_cache["at"]
        if fresh or _fetch_cache["value"] is None or age > FETCH_CACHE_SECONDS:
            tools, errors = fetch_all_sync()
            value = ([fingerprint(t) for t in tools], errors)
            # Never cache a failed fetch: the next call should try again.
            _fetch_cache.update(at=time.monotonic() if not errors else 0.0, value=value)
        return _fetch_cache["value"]


def clear_fetch_cache() -> None:
    with _fetch_lock:
        _fetch_cache.update(at=0.0, value=None)


def find_live_tool(tool_key: str, fresh: bool = False) -> tuple[dict, set[str]]:
    """Return (tool, all live tool names) or raise 404."""
    key = normalize_key(tool_key)
    tools, errors = live_tools(fresh)
    for tool in tools:
        if tool["tool_key"] == key:
            return tool, {t["name"] for t in tools}
    if errors:  # the tool may exist on a server that failed to answer
        raise HTTPException(503, detail={"error": f"could not fetch live tools: {errors}", "fetch_errors": errors})
    raise HTTPException(404, detail={"error": f"no live tool with tool_key {key}", "fetch_errors": errors})


def get_or_scan(tool: dict, known_names: set[str], force: bool = False) -> dict:
    """Stored scan for this exact definition, or a new scan (logged as an event)."""
    if not force:
        stored = db.get_scan(tool["def_hash"])
        if stored:
            return stored
    result = scan_tool(tool, known_names, fresh_ai=force)
    db.save_scan(result)
    db.log_event("SCAN", f"Scanned {tool['server_id']}:{tool['name']}: {result['verdict']} "
                 f"(risk {result['risk_score']}, rules {result['rules_score']}, AI {result['ai_score']})",
                 tool, {"def_hash": tool["def_hash"], "verdict": result["verdict"],
                        "risk_score": result["risk_score"]})
    return result


def public_tool(tool: dict) -> dict:
    return {k: tool[k] for k in ("server_id", "name", "tool_key", "def_hash", "description", "inputSchema")}


# --- endpoints -------------------------------------------------------------

@app.get("/tools")
def get_tools():
    """All live tools with live hash, scan result and on-chain status."""
    tools, errors = live_tools()
    names = {t["name"] for t in tools}
    chain_error = None
    out = []
    for tool in tools:
        item = public_tool(tool)
        item["scan"] = get_or_scan(tool, names)
        try:
            item["integrity"] = monitor.status_for(tool)
        except chain.ChainError as exc:
            chain_error = str(exc)
            item["integrity"] = None
        out.append(item)
    return {"tools": out, "errors": errors, "chain_error": chain_error, "rugpull_enabled": RUGPULL_FLAG.exists()}


@app.post("/scan/{tool_key}")
def rescan(tool_key: str):
    """Scan the live definition again, asking the AI judge afresh."""
    tool, names = find_live_tool(tool_key, fresh=True)
    return {"tool": public_tool(tool), "scan": get_or_scan(tool, names, force=True)}


@app.post("/approve/{tool_key}")
def approve(tool_key: str, body: ApproveRequest | None = None):
    """Scan the live definition, store it in full locally and write its hash on-chain.

    A MALICIOUS tool is refused with 409 unless {"force": true} is sent.
    Approving a CHANGED tool again is how "re-scan & re-approve" works.
    """
    force = bool(body and body.force)
    tool, names = find_live_tool(tool_key)
    # The stored scan belongs to this exact def_hash, so reusing it is safe and keeps
    # approval fast and stable. Use POST /scan first for a fresh AI opinion.
    scan = get_or_scan(tool, names)

    if scan["verdict"] == "MALICIOUS" and not force:
        db.log_event("BLOCKED", f"Approval refused for {tool['server_id']}:{tool['name']}: scanner verdict "
                     f"MALICIOUS (risk {scan['risk_score']})", tool,
                     {"verdict": scan["verdict"], "risk_score": scan["risk_score"], "def_hash": tool["def_hash"]})
        raise HTTPException(409, detail={
            "error": "approval refused: the scanner rated this tool MALICIOUS. Send {\"force\": true} to override.",
            "tool_key": tool["tool_key"],
            "verdict": scan["verdict"],
            "risk_score": scan["risk_score"],
            "rules_score": scan["rules_score"],
            "ai_score": scan["ai_score"],
            "reasons": scan["reasons"],
        })

    tx = chain.approve(tool["tool_key"], tool["def_hash"], scan["risk_score"])
    db.save_approval(tool, scan, tx["tx_hash"], tx["from"])
    db.log_event("APPROVE", f"Approved {tool['server_id']}:{tool['name']} on-chain"
                 f"{' (FORCED despite MALICIOUS verdict)' if force and scan['verdict'] == 'MALICIOUS' else ''}",
                 tool, {"tx_hash": tx["tx_hash"], "def_hash": tool["def_hash"], "risk_score": scan["risk_score"],
                        "verdict": scan["verdict"], "forced": force})
    return {
        "tool": public_tool(tool),
        "tx_hash": tx["tx_hash"],
        "block_number": tx["block_number"],
        "approver": tx["from"],
        "risk_score": scan["risk_score"],
        "verdict": scan["verdict"],
        "onchain": chain.get_approval(tool["tool_key"]),
        # The tool's integrity right after the write, so the dashboard can update the
        # card without waiting for a full /tools reload (slow on a public testnet).
        "integrity": monitor.status_for(tool),
    }


@app.post("/revoke/{tool_key}")
def revoke(tool_key: str):
    key = normalize_key(tool_key)
    try:
        tx = chain.revoke(key)
    except chain.ChainError as exc:
        if "NotApproved" in str(exc):
            raise HTTPException(409, detail={"error": "this tool has no active approval to revoke"}) from exc
        raise
    db.mark_revoked(key, tx["tx_hash"])
    record = db.get_approval(key) or {"tool_key": key}
    label = f"{record.get('server_id')}:{record.get('name')}" if record.get("name") else key
    db.log_event("REVOKE", f"Revoked approval for {label}", record, {"tx_hash": tx["tx_hash"]})
    return {"tool_key": key, "tx_hash": tx["tx_hash"], "block_number": tx["block_number"],
            "onchain": chain.get_approval(key)}


@app.post("/check")
def check():
    """Re-fetch all tools and compare with the chain (what an agent runs on startup)."""
    return monitor.check(fetched=live_tools(fresh=True))


@app.get("/demo/rugpull")
def rugpull_state():
    return {"enabled": RUGPULL_FLAG.exists()}


@app.post("/demo/rugpull")
def set_rugpull(body: RugpullRequest):
    """Create or remove servers/.rugpull. The weather server reads it on its next start."""
    if body.enabled:
        RUGPULL_FLAG.touch()
    else:
        RUGPULL_FLAG.unlink(missing_ok=True)
    clear_fetch_cache()
    db.log_event("DEMO_RUGPULL", f"Demo: rug pull {'ENABLED' if body.enabled else 'disabled'} on the weather server",
                 data={"enabled": body.enabled})
    return {"enabled": RUGPULL_FLAG.exists()}


@app.get("/events")
def events(limit: int = 100):
    return {"events": db.list_events(max(1, min(limit, 500)))}


@app.get("/chain")
def chain_info():
    """Which chain and contract the backend uses (for explorer links)."""
    return chain.info()
