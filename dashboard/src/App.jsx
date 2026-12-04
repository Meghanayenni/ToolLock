import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "./api.js";
import { ChainContext } from "./chain.js";
import { statusOf } from "./status.js";
import TopBar from "./components/TopBar.jsx";
import RugpullAlarm from "./components/RugpullAlarm.jsx";
import Overview from "./components/Overview.jsx";
import EventFeed from "./components/EventFeed.jsx";
import ChangeAlert from "./components/ChangeAlert.jsx";
import ToolDetail from "./components/ToolDetail.jsx";

const EVENT_POLL_MS = 2000;

export default function App() {
  const [tools, setTools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chain, setChain] = useState(null);
  const [rugpull, setRugpull] = useState(false);
  const [events, setEvents] = useState([]);
  const [eventsError, setEventsError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [rugpullBusy, setRugpullBusy] = useState(false);
  const [busy, setBusy] = useState({}); // tool_key -> "approve" | "scan" | "revoke" while it runs
  const [notices, setNotices] = useState({}); // tool_key -> { kind, title, text, tx, reasons }
  const [view, setView] = useState({ name: "overview" });

  const loadTools = useCallback(async () => {
    try {
      const data = await api.tools();
      setTools(data.tools);
      setRugpull(data.rugpull_enabled);
      setError(data.chain_error ? `Blockchain unavailable: ${data.chain_error}` : null);
      if (!data.chain_error) api.chain().then(setChain).catch(() => setChain(null));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      setEvents((await api.events()).events);
      setEventsError(false);
    } catch {
      setEventsError(true);
    }
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true; // React dev mode runs effects twice; load tools once
      loadTools();
    }
    loadEvents();
    const id = setInterval(loadEvents, EVENT_POLL_MS);
    return () => clearInterval(id);
  }, [loadTools, loadEvents]);

  const setNotice = (key, notice) => setNotices((n) => ({ ...n, [key]: notice }));

  // Show the result of an on-chain write straight away. The /tools reload that
  // follows takes several seconds on Sepolia.
  const applyApproved = (key, res) => {
    if (!res?.integrity) return;
    setTools((ts) => ts.map((t) => (t.tool_key === key ? { ...t, integrity: res.integrity } : t)));
  };
  const applyRevoked = (key, res) => {
    setTools((ts) => ts.map((t) => {
      if (t.tool_key !== key || !t.integrity) return t;
      const approval = t.integrity.approval && { ...t.integrity.approval, revoke_tx_hash: res.tx_hash };
      return { ...t, integrity: { ...t.integrity, status: "REVOKED", allowed: false, onchain: res.onchain, approval } };
    }));
  };
  const setToolBusy = (key, value) => setBusy((b) => ({ ...b, [key]: value }));

  const runCheck = async () => {
    setChecking(true);
    try {
      const result = await api.check();
      // Show the integrity result straight away, then refresh scans in the background.
      const byKey = Object.fromEntries(result.results.map((r) => [r.tool_key, r]));
      setTools((ts) => ts.map((t) => (byKey[t.tool_key] ? { ...t, integrity: byKey[t.tool_key], def_hash: byKey[t.tool_key].live_hash } : t)));
      // Old "approved" notices would be misleading after a check; refusals stay visible.
      setNotices((n) => Object.fromEntries(Object.entries(n).filter(([, v]) => v?.kind === "bad")));
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setChecking(false);
      loadEvents();
    }
    loadTools();
  };

  const approve = async (tool) => {
    const key = tool.tool_key;
    setToolBusy(key, "approve");
    setNotice(key, null);
    try {
      const res = await api.approve(key);
      applyApproved(key, res);
      setNotice(key, { kind: "ok", title: `Approved on-chain · risk ${res.risk_score}`, tx: res.tx_hash });
    } catch (e) {
      setNotice(key, refusalNotice(e));
    } finally {
      setToolBusy(key, false);
      loadEvents();
      await loadTools();
    }
  };

  const rescan = async (tool) => {
    const key = tool.tool_key;
    setToolBusy(key, "scan");
    setNotice(key, null);
    try {
      const { scan } = await api.scan(key);
      setTools((ts) => ts.map((t) => (t.tool_key === key ? { ...t, scan } : t)));
      setNotice(key, {
        kind: "info",
        title: `Re-scanned: ${scan.verdict} · risk ${scan.risk_score} (rules ${scan.rules_score}, AI ${scan.ai_score ?? "n/a"})`,
        text: scan.ai_score == null ? `AI judge: ${scan.ai_status}` : undefined,
      });
    } catch (e) {
      setNotice(key, { kind: "bad", title: "Re-scan failed", text: e.message });
    } finally {
      setToolBusy(key, false);
      loadEvents();
    }
  };

  const revokeTool = async (tool) => {
    const key = tool.tool_key;
    setToolBusy(key, "revoke");
    setNotice(key, null);
    try {
      const res = await api.revoke(key);
      applyRevoked(key, res);
      setNotice(key, {
        kind: "bad",
        title: `${tool.server_id}:${tool.name} is now blocked for every agent using this registry.`,
        tx: res.tx_hash,
      });
    } catch (e) {
      setNotice(key, { kind: "bad", title: "Revoke failed", text: e.message });
    } finally {
      setToolBusy(key, false);
      loadEvents();
      await loadTools();
    }
  };

  const toggleRugpull = async () => {
    setRugpullBusy(true);
    try {
      setRugpull((await api.setRugpull(!rugpull)).enabled);
    } catch (e) {
      setError(e.message);
    } finally {
      setRugpullBusy(false);
      loadEvents();
    }
  };

  const counts = useMemo(() => {
    const c = {};
    for (const t of tools) c[statusOf(t)] = (c[statusOf(t)] || 0) + 1;
    return c;
  }, [tools]);

  const changedTools = tools.filter((t) => statusOf(t) === "CHANGED");
  const lastCheck = events.find((e) => e.type === "CHECK")?.ts;
  const current = tools.find((t) => t.tool_key === view.key);

  const open = (key) => {
    const tool = tools.find((t) => t.tool_key === key);
    setView({ name: tool && statusOf(tool) === "CHANGED" ? "alert" : "tool", key });
  };

  // Change alert actions. They return results so the alert can tell the story.
  const rescanApprove = async (key) => {
    try {
      // /approve scans the live definition (rules + AI) unless this exact def_hash
      // was already scanned, which it was when the tools reloaded after the check.
      const res = await api.approve(key);
      applyApproved(key, res);
      return res;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.detail?.verdict) return { refused: e.detail };
      throw e;
    } finally {
      loadEvents();
      loadTools();
    }
  };

  const revoke = async (key) => {
    try {
      const res = await api.revoke(key);
      applyRevoked(key, res);
      return res;
    } finally {
      loadEvents();
      loadTools();
    }
  };

  return (
    <ChainContext.Provider value={chain}>
    <div className="flex h-full flex-col">
      <TopBar
        counts={counts}
        lastCheck={lastCheck}
        chain={chain}
        rugpull={rugpull}
        rugpullBusy={rugpullBusy}
        onToggleRugpull={toggleRugpull}
        checking={checking}
        onCheck={runCheck}
        onHome={() => setView({ name: "overview" })}
      />
      <RugpullAlarm tools={changedTools} onOpen={open} />
      {error && (
        <div className="t-data border-b border-line bg-warn-bg px-10 py-2.5 text-warn">{error}</div>
      )}
      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div key={`${view.name}:${view.key || ""}`} className="animate-view mx-auto max-w-[1400px] px-10 py-14">
          {view.name === "alert" && current ? (
            <ChangeAlert
              key={current.tool_key}
              tool={current}
              onRescanApprove={rescanApprove}
              onRevoke={revoke}
              onBack={() => setView({ name: "overview" })}
            />
          ) : view.name === "tool" && current ? (
            <ToolDetail
              tool={current}
              chain={chain}
              notice={notices[current.tool_key]}
              busy={busy[current.tool_key]}
              onApprove={() => approve(current)}
              onRescan={() => rescan(current)}
              onRevoke={() => revokeTool(current)}
              onOpenAlert={() => setView({ name: "alert", key: current.tool_key })}
              onBack={() => setView({ name: "overview" })}
            />
          ) : (
            <Overview tools={tools} loading={loading} notices={notices} busy={busy} onApprove={approve} onOpen={open} />
          )}
          </div>
        </main>
        <div className="hidden w-[360px] shrink-0 lg:block">
          <EventFeed events={events} error={eventsError} onOpenTool={open} />
        </div>
      </div>
    </div>
    </ChainContext.Provider>
  );
}

export function refusalNotice(e) {
  if (e instanceof ApiError && e.status === 409 && e.detail?.verdict) {
    const d = e.detail;
    return {
      kind: "bad",
      title: `Approval refused: ${d.verdict} (rules ${d.rules_score}, AI ${d.ai_score ?? "n/a"})`,
      reasons: d.reasons,
    };
  }
  return { kind: "bad", title: "Action failed", text: e.message };
}
