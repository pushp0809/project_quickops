import type { FieldErrors } from "./validation";

export function errorResponse(status: number, message: string, fields?: FieldErrors) {
  return Response.json({ error: { message, fields } }, { status });
}

/** Turns unexpected failures into a JSON 500 without leaking internals. */
export async function handle(work: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    console.error(error);
    return errorResponse(500, "Something went wrong on the server. Please try again.");
  }
}
