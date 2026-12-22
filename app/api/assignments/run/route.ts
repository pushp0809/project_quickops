import { handle } from "@/lib/http";
import { getStore } from "@/lib/store";

export function POST() {
  return handle(() => Response.json(getStore().runAssignment()));
}
