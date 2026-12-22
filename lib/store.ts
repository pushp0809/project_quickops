import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import seed from "../data/seed.json";
import { planAssignments } from "./assignment";
import type { Agent, AgentWithLoad, NewRequest, OpsRequest, RunSummary } from "./types";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    skills TEXT NOT NULL, -- JSON array
    capacity_points INTEGER NOT NULL CHECK (capacity_points >= 0)
  );
  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    priority INTEGER NOT NULL CHECK (priority IN (1, 2, 3)),
    skill TEXT NOT NULL CHECK (skill IN ('api', 'ui', 'data', 'security')),
    effort_points INTEGER NOT NULL CHECK (effort_points BETWEEN 1 AND 5),
    created_at TEXT NOT NULL,
    assigned_agent_id TEXT REFERENCES agents (id),
    unassigned_reason TEXT CHECK (unassigned_reason IN ('no_matching_skill', 'no_capacity')),
    CHECK (assigned_agent_id IS NULL OR unassigned_reason IS NULL)
  );
`;

export class Store {
  private db: DatabaseSync;

  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
    this.transaction(() => {
      this.db.exec(SCHEMA);
      this.seedIfEmpty();
    });
  }

  listAgents(): AgentWithLoad[] {
    const rows = this.db
      .prepare(
        `SELECT a.id, a.name, a.skills, a.capacity_points AS capacityPoints,
                a.capacity_points - COALESCE(SUM(r.effort_points), 0) AS remainingPoints
         FROM agents a LEFT JOIN requests r ON r.assigned_agent_id = a.id
         GROUP BY a.id ORDER BY a.id`,
      )
      .all() as unknown as (Omit<AgentWithLoad, "skills"> & { skills: string })[];
    return rows.map((row) => ({ ...row, skills: JSON.parse(row.skills) as Agent["skills"] }));
  }

  listRequests(): OpsRequest[] {
    const rows = this.db
      .prepare(
        `SELECT id, title, priority, skill, effort_points AS effortPoints,
                created_at AS createdAt, assigned_agent_id AS assignedAgentId,
                unassigned_reason AS unassignedReason
         FROM requests ORDER BY priority, julianday(created_at), rowid`,
      )
      .all() as unknown as OpsRequest[];
    return rows.map((row) => ({ ...row }));
  }

  createRequest(input: NewRequest): OpsRequest {
    return this.transaction(() => {
      const { next } = this.db
        .prepare("SELECT COALESCE(MAX(CAST(SUBSTR(id, 2) AS INTEGER)), 100) + 1 AS next FROM requests")
        .get() as { next: number };
      const request: OpsRequest = {
        id: `R${next}`,
        ...input,
        createdAt: new Date().toISOString(),
        assignedAgentId: null,
        unassignedReason: null,
      };
      this.insertRequest(request);
      return request;
    });
  }

  runAssignment(): RunSummary {
    // Reading and writing under one write lock means two overlapping runs
    // cannot both spend the same capacity.
    return this.transaction(() => {
      const summary = planAssignments(this.listAgents(), this.listRequests());
      const assign = this.db.prepare(
        `UPDATE requests SET assigned_agent_id = ?, unassigned_reason = NULL
         WHERE id = ? AND assigned_agent_id IS NULL`,
      );
      const markUnassigned = this.db.prepare(
        "UPDATE requests SET unassigned_reason = ? WHERE id = ? AND assigned_agent_id IS NULL",
      );
      for (const { requestId, agentId } of summary.assigned) assign.run(agentId, requestId);
      for (const { requestId, reason } of summary.unassigned) markUnassigned.run(reason, requestId);
      return summary;
    });
  }

  close() {
    this.db.close();
  }

  private seedIfEmpty() {
    const { count } = this.db.prepare("SELECT COUNT(*) AS count FROM agents").get() as { count: number };
    if (count > 0) return;

    const insertAgent = this.db.prepare(
      "INSERT INTO agents (id, name, skills, capacity_points) VALUES (?, ?, ?, ?)",
    );
    for (const a of seed.agents) {
      insertAgent.run(a.id, a.name, JSON.stringify(a.skills), a.capacityPoints);
    }
    for (const r of seed.requests) this.insertRequest(r);
  }

  private insertRequest(r: Pick<OpsRequest, "id" | "title" | "effortPoints" | "createdAt"> & { priority: number; skill: string }) {
    this.db
      .prepare(
        `INSERT INTO requests (id, title, priority, skill, effort_points, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(r.id, r.title, r.priority, r.skill, r.effortPoints, r.createdAt);
  }

  private transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

// Kept on globalThis so hot reloads in development reuse the same connection.
const shared = globalThis as typeof globalThis & { opsQueueStore?: Store };

export function getStore(): Store {
  shared.opsQueueStore ??= new Store(
    process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "ops-queue.db"),
  );
  return shared.opsQueueStore;
}
