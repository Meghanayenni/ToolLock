// Small client for the ToolLock API (core/main.py).
const BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(status, detail) {
    super(typeof detail === "string" ? detail : detail?.error || `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Cannot reach the ToolLock API at ${BASE}. Is uvicorn running?`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.detail ?? data);
  return data;
}

export const api = {
  base: BASE,
  tools: () => request("GET", "/tools"),
  check: () => request("POST", "/check"),
  scan: (key) => request("POST", `/scan/${key}`),
  approve: (key) => request("POST", `/approve/${key}`, {}),
  revoke: (key) => request("POST", `/revoke/${key}`),
  rugpull: () => request("GET", "/demo/rugpull"),
  setRugpull: (enabled) => request("POST", "/demo/rugpull", { enabled }),
  events: (limit = 60) => request("GET", `/events?limit=${limit}`),
  chain: () => request("GET", "/chain"),
};
