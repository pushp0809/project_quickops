import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Store } from "../lib/store";

let dir: string;
let store: Store;
const open = () => new Store(path.join(dir, "test.db"));

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "ops-queue-"));
  store = open();
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("Store", () => {
  it("assigns the seed data as worked out by hand", () => {
    const summary = store.runAssignment();
    expect(summary.assignedCount).toBe(6);
    expect(summary.assigned).toEqual([
      { requestId: "R101", agentId: "A2" },
      { requestId: "R103", agentId: "A3" },
      { requestId: "R102", agentId: "A1" },
      { requestId: "R107", agentId: "A1" },
      { requestId: "R104", agentId: "A2" },
      { requestId: "R109", agentId: "A2" },
    ]);
    expect(summary.unassigned).toEqual([
      { requestId: "R105", reason: "no_matching_skill" },
      { requestId: "R106", reason: "no_capacity" },
      { requestId: "R108", reason: "no_capacity" },
    ]);
  });

  it("changes nothing on a second run", () => {
    const first = store.runAssignment();
    const before = store.listRequests();
    const second = store.runAssignment();

    expect(second.assignedCount).toBe(0);
    expect(second.unassigned).toEqual(first.unassigned);
    expect(store.listRequests()).toEqual(before);
  });

  it("keeps new requests and assignments after reopening, without seeding again", () => {
    const created = store.createRequest({ title: "New one", priority: 1, skill: "ui", effortPoints: 1 });
    store.runAssignment();
    const before = store.listRequests();
    store.close();

    store = open();
    expect(store.listRequests()).toEqual(before);
    expect(before).toHaveLength(10);
    expect(before.find((r) => r.id === created.id)?.assignedAgentId).not.toBeNull();
  });

  it("gives each new request its own ID", () => {
    const input = { title: "Same title", priority: 1, skill: "ui", effortPoints: 1 } as const;
    expect([store.createRequest(input).id, store.createRequest(input).id]).toEqual(["R110", "R111"]);
  });

  it("does not move existing work when an urgent request arrives later", () => {
    store.runAssignment();
    const before = store.listRequests();
    const urgent = store.createRequest({ title: "Urgent", priority: 1, skill: "api", effortPoints: 5 });

    expect(store.runAssignment().unassignedIds).toContain(urgent.id);
    expect(store.listRequests().filter((r) => r.id !== urgent.id)).toEqual(before);
  });
});
