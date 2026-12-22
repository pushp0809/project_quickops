export const SKILLS = ["api", "ui", "data", "security"] as const;
export const PRIORITIES = [1, 2, 3] as const;

export type Skill = (typeof SKILLS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type UnassignedReason = "no_matching_skill" | "no_capacity";

export interface Agent {
  id: string;
  name: string;
  skills: Skill[];
  capacityPoints: number;
}

export interface AgentWithLoad extends Agent {
  remainingPoints: number;
}

export interface NewRequest {
  title: string;
  priority: Priority;
  skill: Skill;
  effortPoints: number;
}

export interface OpsRequest extends NewRequest {
  id: string;
  createdAt: string;
  assignedAgentId: string | null;
  // null on an unassigned request means no run has looked at it yet
  unassignedReason: UnassignedReason | null;
}

export interface RunSummary {
  assignedCount: number;
  assigned: { requestId: string; agentId: string }[];
  unassignedIds: string[];
  unassigned: { requestId: string; reason: UnassignedReason }[];
}
