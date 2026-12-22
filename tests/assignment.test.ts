import { describe, expect, it } from "vitest";
import { planAssignments } from "../lib/assignment";
import type { Agent, OpsRequest } from "../lib/types";

const agent = (id: string, skills: Agent["skills"], capacityPoints: number): Agent => ({
  id,
  name: id,
  skills,
  capacityPoints,
});

const request = (id: string, overrides: Partial<OpsRequest> = {}): OpsRequest => ({
  id,
  title: `Request ${id}`,
  priority: 2,
  createdAt: "2026-11-10T09:00:00Z",
  skill: "api",
  effortPoints: 1,
  assignedAgentId: null,
  unassignedReason: null,
  ...overrides,
});

describe("planAssignments", () => {
  it("records no_matching_skill when nobody has the skill", () => {
    const plan = planAssignments([agent("A1", ["api"], 5)], [request("R1", { skill: "security" })]);
    expect(plan.unassigned).toEqual([{ requestId: "R1", reason: "no_matching_skill" }]);
  });

  it("records no_capacity when skilled agents are too full, even if others have room", () => {
    const agents = [agent("A1", ["api"], 2), agent("A2", ["ui"], 5)];
    const plan = planAssignments(agents, [request("R1", { effortPoints: 3 })]);
    expect(plan.unassigned).toEqual([{ requestId: "R1", reason: "no_capacity" }]);
  });

  it("allows a request that uses exactly the remaining capacity", () => {
    const plan = planAssignments([agent("A1", ["api"], 3)], [request("R1", { effortPoints: 3 })]);
    expect(plan.assigned).toEqual([{ requestId: "R1", agentId: "A1" }]);
  });

  it("picks the agent with the most capacity left", () => {
    const plan = planAssignments([agent("A1", ["api"], 3), agent("A2", ["api"], 5)], [request("R1")]);
    expect(plan.assigned[0].agentId).toBe("A2");
  });

  it("breaks a tie by lowest agent ID, whatever order agents arrive in", () => {
    const plan = planAssignments([agent("A2", ["api"], 4), agent("A1", ["api"], 4)], [request("R1")]);
    expect(plan.assigned[0].agentId).toBe("A1");
  });

  it("orders by priority, then createdAt, then ID", () => {
    const plan = planAssignments([agent("A1", ["api"], 10)], [
      request("R101"),
      request("R99"),
      request("R98", { createdAt: "2026-11-10T09:05:00Z" }),
      request("R97", { priority: 1, createdAt: "2026-11-10T10:00:00Z" }),
    ]);
    expect(plan.assigned.map((a) => a.requestId)).toEqual(["R97", "R99", "R101", "R98"]);
  });

  it("compares createdAt as a time, not as text", () => {
    const plan = planAssignments([agent("A1", ["api"], 1)], [
      request("R1", { createdAt: "2026-11-10T09:00:00.500Z" }),
      request("R2", { createdAt: "2026-11-10T09:00:00Z" }),
    ]);
    expect(plan.assigned).toEqual([{ requestId: "R2", agentId: "A1" }]);
  });

  it("counts existing assignments against capacity and leaves them alone", () => {
    const plan = planAssignments([agent("A1", ["api"], 3)], [
      request("R1", { priority: 3, effortPoints: 2, assignedAgentId: "A1" }),
      request("R2", { priority: 1, effortPoints: 2 }),
    ]);
    expect(plan.assigned).toEqual([]);
    expect(plan.unassigned).toEqual([{ requestId: "R2", reason: "no_capacity" }]);
  });
});
