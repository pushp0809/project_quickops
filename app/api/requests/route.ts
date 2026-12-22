import { errorResponse, handle } from "@/lib/http";
import { getStore } from "@/lib/store";
import { validateNewRequest } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => Response.json({ requests: getStore().listRequests() }));
}

export function POST(req: Request) {
  return handle(async () => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse(400, "Request body is not valid JSON.");
    }

    const result = validateNewRequest(body);
    if (!result.ok) {
      return errorResponse(400, "Please correct the highlighted fields.", result.errors);
    }
    return Response.json({ request: getStore().createRequest(result.value) }, { status: 201 });
  });
}
