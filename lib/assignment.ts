import type { Agent, OpsRequest, RunSummary } from "./types";

// Numeric collation so that R99 sorts before R101.
const idCollator = new Intl.Collator("en", { numeric: true });

export function compareRequests(a: OpsRequest, b: OpsRequest): number {
  return (
    a.priority - b.priority ||
    // Compare as times: "09:00:00Z" and "09:00:00.000Z" are equal but differ as strings.
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    idCollator.compare(a.id, b.id)
  );
}

/**
 * Decides what a run should do, without touching its inputs or the database.
 * Requests that already have an agent only count towards that agent's load.
 */
export function planAssignments(agents: Agent[], requests: OpsRequest[]): RunSummary {
  const remaining = new Map(agents.map((a) => [a.id, a.capacityPoints]));
  for (const r of requests) {
    if (r.assignedAgentId !== null) {
      remaining.set(r.assignedAgentId, (remaining.get(r.assignedAgentId) ?? 0) - r.effortPoints);
    }
  }

  const assigned: RunSummary["assigned"] = [];
  const unassigned: RunSummary["unassigned"] = [];
  const queue = requests.filter((r) => r.assignedAgentId === null).sort(compareRequests);

  for (const request of queue) {
    const skilled = agents.filter((a) => a.skills.includes(request.skill));
    if (skilled.length === 0) {
      unassigned.push({ requestId: request.id, reason: "no_matching_skill" });
      continue;
    }

    // The effort is the same for every candidate, so the agent with the most
    // capacity now is also the one with the most left after the assignment.
    const [best] = skilled
      .filter((a) => remaining.get(a.id)! >= request.effortPoints)
      .sort(
        (a, b) => remaining.get(b.id)! - remaining.get(a.id)! || idCollator.compare(a.id, b.id),
      );
    if (!best) {
      unassigned.push({ requestId: request.id, reason: "no_capacity" });
      continue;
    }

    remaining.set(best.id, remaining.get(best.id)! - request.effortPoints);
    assigned.push({ requestId: request.id, agentId: best.id });
  }

  return {
    assignedCount: assigned.length,
    assigned,
    unassignedIds: unassigned.map((u) => u.requestId),
    unassigned,
  };
}
