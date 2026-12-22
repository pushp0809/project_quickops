"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SKILLS, type AgentWithLoad, type OpsRequest, type RunSummary, type UnassignedReason } from "@/lib/types";
import { validateNewRequest, type FieldErrors } from "@/lib/validation";

const PRIORITY_LABELS = { 1: "P1 High", 2: "P2 Medium", 3: "P3 Low" };
const REASON_LABELS: Record<UnassignedReason, string> = {
  no_matching_skill: "No agent has this skill",
  no_capacity: "No skilled agent has enough capacity",
};
const EMPTY_FORM = { title: "", priority: "2", skill: "api", effortPoints: "1" };

type Notice = { kind: "success" | "error"; text: string; details?: string[] };

class ApiError extends Error {
  constructor(message: string, readonly fields?: FieldErrors) {
    super(message);
  }
}

async function callApi<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError("Could not reach the server.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || body === null) {
    throw new ApiError(body?.error?.message ?? `Unexpected response (${res.status}).`, body?.error?.fields);
  }
  return body as T;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");

export default function QueuePage() {
  const [agents, setAgents] = useState<AgentWithLoad[]>([]);
  const [requests, setRequests] = useState<OpsRequest[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [priority, setPriority] = useState("all");
  const [assignment, setAssignment] = useState("all");
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState<"create" | "run" | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [a, r] = await Promise.all([
        callApi<{ agents: AgentWithLoad[] }>("/api/agents"),
        callApi<{ requests: OpsRequest[] }>("/api/requests"),
      ]);
      setAgents(a.agents);
      setRequests(r.requests);
      setLoadError("");
    } catch (error) {
      setLoadError(messageOf(error));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function createRequest(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    const input = {
      ...form,
      priority: Number(form.priority),
      effortPoints: Number(form.effortPoints),
    };
    const checked = validateNewRequest(input);
    setErrors(checked.ok ? {} : checked.errors);
    if (!checked.ok) return;

    setBusy("create");
    try {
      const { request } = await callApi<{ request: OpsRequest }>("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checked.value),
      });
      setForm(EMPTY_FORM);
      setNotice({ kind: "success", text: `Added ${request.id}: ${request.title}` });
      await refresh();
    } catch (error) {
      if (error instanceof ApiError && error.fields) setErrors(error.fields);
      setNotice({ kind: "error", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  async function runAssignment() {
    setNotice(null);
    setBusy("run");
    try {
      const summary = await callApi<RunSummary>("/api/assignments/run", { method: "POST" });
      setNotice({
        kind: "success",
        text: `Assigned ${summary.assignedCount}. Left unassigned: ${summary.unassigned.length}.`,
        details: summary.unassigned.map((u) => `${u.requestId}: ${REASON_LABELS[u.reason]}`),
      });
      await refresh();
    } catch (error) {
      setNotice({ kind: "error", text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  }

  const agentNames = new Map(agents.map((a) => [a.id, a.name]));
  const visible = (requests ?? []).filter(
    (r) =>
      (priority === "all" || r.priority === Number(priority)) &&
      (assignment === "all" || (r.assignedAgentId !== null) === (assignment === "assigned")),
  );

  function assignmentCell(r: OpsRequest) {
    if (r.assignedAgentId) {
      return <span className="tag assigned">{agentNames.get(r.assignedAgentId) ?? r.assignedAgentId}</span>;
    }
    if (r.unassignedReason) {
      return (
        <>
          <span className="tag unassigned">Unassigned</span>
          <small>{REASON_LABELS[r.unassignedReason]}</small>
        </>
      );
    }
    return <span className="tag">Not run yet</span>;
  }

  return (
    <main>
      <header>
        <h1>Ops Queue</h1>
        <button className="primary" onClick={runAssignment} disabled={busy !== null || !requests}>
          {busy === "run" ? "Running…" : "Run assignment"}
        </button>
      </header>

      <div aria-live="polite">
        {notice && (
          <div className={`notice ${notice.kind}`}>
            <strong>{notice.text}</strong>
            {notice.details && notice.details.length > 0 && (
              <ul>
                {notice.details.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {loadError && (
          <div className="notice error">
            <strong>Could not load the queue. {loadError}</strong>{" "}
            <button onClick={() => void refresh()}>Retry</button>
          </div>
        )}
      </div>

      {agents.length > 0 && (
        <section className="agents" aria-label="Agents">
          {agents.map((a) => (
            <div key={a.id} className="panel">
              <strong>{a.name}</strong> <span className="muted">{a.skills.join(", ")}</span>
              <div>
                {a.remainingPoints} of {a.capacityPoints} points free
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="layout">
        <section aria-labelledby="queue-heading">
          <div className="toolbar">
            <h2 id="queue-heading">Requests</h2>
            <label>
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="all">All</option>
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              Assignment
              <select value={assignment} onChange={(e) => setAssignment(e.target.value)}>
                <option value="all">All</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
              </select>
            </label>
          </div>

          {requests === null ? (
            !loadError && <p className="panel" role="status">Loading requests…</p>
          ) : visible.length === 0 ? (
            <p className="panel">No requests match these filters.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Priority</th>
                  <th>Skill</th>
                  <th>Effort</th>
                  <th>Assignment</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Request">
                      <strong>{r.title}</strong>
                      <small>
                        {r.id} · {r.createdAt.slice(0, 16).replace("T", " ")} UTC
                      </small>
                    </td>
                    <td data-label="Priority">
                      <span className={`tag p${r.priority}`}>{PRIORITY_LABELS[r.priority]}</span>
                    </td>
                    <td data-label="Skill">{r.skill}</td>
                    <td data-label="Effort">{r.effortPoints}</td>
                    <td data-label="Assignment">{assignmentCell(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <form className="panel" onSubmit={createRequest} noValidate>
          <h2>Add a request</h2>
          <label>
            Title
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "title-error" : undefined}
            />
          </label>
          {errors.title && <p id="title-error" className="field-error">{errors.title}</p>}
          <label>
            Priority
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {errors.priority && <p className="field-error">{errors.priority}</p>}
          <label>
            Skill
            <select value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })}>
              {SKILLS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {errors.skill && <p className="field-error">{errors.skill}</p>}
          <label>
            Effort points (1 to 5)
            <input
              type="number"
              min={1}
              max={5}
              value={form.effortPoints}
              onChange={(e) => setForm({ ...form, effortPoints: e.target.value })}
              aria-invalid={Boolean(errors.effortPoints)}
              aria-describedby={errors.effortPoints ? "effort-error" : undefined}
            />
          </label>
          {errors.effortPoints && <p id="effort-error" className="field-error">{errors.effortPoints}</p>}
          <button className="primary" disabled={busy !== null}>
            {busy === "create" ? "Adding…" : "Add request"}
          </button>
        </form>
      </div>
    </main>
  );
}
