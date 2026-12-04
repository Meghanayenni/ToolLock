"""SQLite storage.

- approvals: the FULL approved definition of each tool (the chain only holds the
  hash; we keep the text so we can show exactly what changed later).
- scans: latest scan result per def_hash, so unchanged tools are not rescanned.
- events: the event feed (scans, approvals, revokes, checks, blocks, rug pulls).

A new connection is opened per call: simple and safe across FastAPI threads.
"""

import json
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
# Each chain gets its own database, so approvals made on the local chain never show
# up against the Sepolia registry (and the reverse). TOOLLOCK_DB overrides this.
_DEFAULT_DB = "toollock-sepolia.db" if os.getenv("CHAIN_NETWORK", "").strip().lower() == "sepolia" else "toollock.db"
DB_PATH = Path(os.getenv("TOOLLOCK_DB") or ROOT / _DEFAULT_DB)

SCHEMA = """
CREATE TABLE IF NOT EXISTS approvals (
    tool_key        TEXT PRIMARY KEY,
    server_id       TEXT NOT NULL,
    name            TEXT NOT NULL,
    def_hash        TEXT NOT NULL,
    canonical_json  TEXT NOT NULL,
    risk_score      INTEGER NOT NULL,
    verdict         TEXT NOT NULL,
    tx_hash         TEXT NOT NULL,
    approver        TEXT NOT NULL,
    approved_at     REAL NOT NULL,
    revoked_at      REAL,
    revoke_tx_hash  TEXT
);
CREATE TABLE IF NOT EXISTS scans (
    def_hash    TEXT PRIMARY KEY,
    tool_key    TEXT NOT NULL,
    result_json TEXT NOT NULL,
    scanned_at  REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    ts        REAL NOT NULL,
    type      TEXT NOT NULL,
    tool_key  TEXT,
    server_id TEXT,
    name      TEXT,
    message   TEXT NOT NULL,
    data_json TEXT
);
"""


@contextmanager
def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


# --- approvals -------------------------------------------------------------

def save_approval(tool: dict, scan: dict, tx_hash: str, approver: str) -> None:
    """Insert or replace the approved definition for a tool."""
    with connect() as conn:
        conn.execute(
            """INSERT OR REPLACE INTO approvals
               (tool_key, server_id, name, def_hash, canonical_json, risk_score, verdict,
                tx_hash, approver, approved_at, revoked_at, revoke_tx_hash)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)""",
            (tool["tool_key"], tool["server_id"], tool["name"], tool["def_hash"], tool["canonical_json"],
             scan["risk_score"], scan["verdict"], tx_hash, approver, time.time()),
        )


def get_approval(tool_key: str) -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM approvals WHERE tool_key = ?", (tool_key,)).fetchone()
    return dict(row) if row else None


def mark_revoked(tool_key: str, tx_hash: str) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE approvals SET revoked_at = ?, revoke_tx_hash = ? WHERE tool_key = ?",
            (time.time(), tx_hash, tool_key),
        )


# --- scans -----------------------------------------------------------------

def save_scan(result: dict) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO scans (def_hash, tool_key, result_json, scanned_at) VALUES (?, ?, ?, ?)",
            (result["def_hash"], result["tool_key"], json.dumps(result, ensure_ascii=False), time.time()),
        )


def get_scan(def_hash: str) -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT result_json FROM scans WHERE def_hash = ?", (def_hash,)).fetchone()
    return json.loads(row["result_json"]) if row else None


# --- events ----------------------------------------------------------------

def log_event(event_type: str, message: str, tool: dict | None = None, data: dict | None = None) -> None:
    """Add an entry to the event feed. `tool` may be any dict with tool_key/server_id/name."""
    tool = tool or {}
    with connect() as conn:
        conn.execute(
            """INSERT INTO events (ts, type, tool_key, server_id, name, message, data_json)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (time.time(), event_type, tool.get("tool_key"), tool.get("server_id"), tool.get("name"), message,
             json.dumps(data, ensure_ascii=False) if data is not None else None),
        )


def list_events(limit: int = 100) -> list[dict]:
    with connect() as conn:
        rows = conn.execute("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    events = []
    for row in rows:
        event = dict(row)
        raw = event.pop("data_json")
        event["data"] = json.loads(raw) if raw else None
        events.append(event)
    return events
