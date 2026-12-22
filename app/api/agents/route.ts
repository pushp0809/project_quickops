import { handle } from "@/lib/http";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => Response.json({ agents: getStore().listAgents() }));
}
