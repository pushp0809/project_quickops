import { PRIORITIES, SKILLS, type NewRequest, type Priority, type Skill } from "./types";

export type FieldErrors = Partial<Record<keyof NewRequest | "body", string>>;
export type ValidationResult =
  | { ok: true; value: NewRequest }
  | { ok: false; errors: FieldErrors };

export function validateNewRequest(input: unknown): ValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: { body: "Request body must be a JSON object." } };
  }

  const { title: rawTitle, priority, skill, effortPoints } = input as Record<string, unknown>;
  const errors: FieldErrors = {};

  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  if (title.length < 3 || title.length > 120) {
    errors.title = "Title must be 3 to 120 characters.";
  }
  // No coercion: "1" is rejected rather than quietly treated as 1.
  if (!PRIORITIES.includes(priority as Priority)) {
    errors.priority = "Priority must be 1, 2 or 3.";
  }
  if (!SKILLS.includes(skill as Skill)) {
    errors.skill = `Skill must be one of: ${SKILLS.join(", ")}.`;
  }
  if (!Number.isInteger(effortPoints) || Number(effortPoints) < 1 || Number(effortPoints) > 5) {
    errors.effortPoints = "Effort must be a whole number from 1 to 5.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      priority: priority as Priority,
      skill: skill as Skill,
      effortPoints: effortPoints as number,
    },
  };
}
