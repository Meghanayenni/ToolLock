"""Connect to each configured MCP server over stdio and list its tools.

Each fetch starts a fresh server process, so a server that changes its
definition at startup (like the weather rug pull) is picked up immediately.
"""

import asyncio
import os
import sys
import threading
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parent.parent
SERVERS_DIR = ROOT / "servers"

# server_id -> server script. server_id is part of every fingerprint and tool_key.
SERVERS = {
    "weather": SERVERS_DIR / "weather_server.py",
    "notes": SERVERS_DIR / "notes_server.py",
    "mailer": SERVERS_DIR / "mailer_server.py",
}

FETCH_TIMEOUT_SECONDS = 20


async def fetch_server(server_id: str, script: Path) -> list[dict]:
    """Return the tools of one server as plain dicts."""
    params = StdioServerParameters(command=sys.executable, args=[str(script)], cwd=str(ROOT))
    with open(os.devnull, "w") as devnull:  # hide server stderr noise
        async with stdio_client(params, errlog=devnull) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await session.list_tools()
    return [
        {
            "server_id": server_id,
            "name": tool.name,
            "description": tool.description or "",
            "inputSchema": tool.inputSchema,
        }
        for tool in result.tools
    ]


async def fetch_all() -> tuple[list[dict], dict[str, str]]:
    """Fetch every configured server.

    Returns (tools, errors). One broken server does not stop the others;
    its error message is returned in `errors` keyed by server_id.
    """
    # Servers start in parallel; results keep the SERVERS order so output is stable.
    results = await asyncio.gather(
        *(asyncio.wait_for(fetch_server(sid, script), FETCH_TIMEOUT_SECONDS) for sid, script in SERVERS.items()),
        return_exceptions=True,
    )
    tools: list[dict] = []
    errors: dict[str, str] = {}
    for server_id, result in zip(SERVERS, results):
        if isinstance(result, BaseException):  # report any failure per server
            errors[server_id] = f"{type(result).__name__}: {result}"
        else:
            tools += result
    return tools, errors


# One fetch at a time: overlapping API requests would otherwise start many
# server processes at once, which is slow and can make a fetch fail.
_FETCH_LOCK = threading.Lock()


def fetch_all_sync() -> tuple[list[dict], dict[str, str]]:
    with _FETCH_LOCK:
        return asyncio.run(fetch_all())
