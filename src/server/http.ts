import { ZodError } from "zod";
import { AppError } from "./errors";
import { getCurrentUser } from "./session";

const statusFor: Record<string, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID: 400,
  CONFLICT: 409,
};

/** JSON route-handler wrapper with the same error mapping as server actions. */
export async function jsonRoute<T>(fn: (userId: string) => Promise<T>): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please sign in to continue." }, { status: 401 });
  try {
    return Response.json(await fn(user.id), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ZodError) return Response.json({ error: "Invalid request." }, { status: 400 });
    if (error instanceof AppError)
      return Response.json({ error: error.message }, { status: statusFor[error.code] ?? 500 });
    console.error(error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
