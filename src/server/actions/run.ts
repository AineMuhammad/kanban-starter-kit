import { ZodError } from "zod";
import type { ActionResult } from "@/lib/result";
import { AppError } from "../errors";
import { requireUserId } from "../session";

/**
 * Wraps a service call for use in a server action: resolves the user, and turns
 * every failure into a typed result the client can roll back on. Unexpected
 * errors are logged and reported generically so internals never leak.
 */
export async function run<T>(fn: (userId: string) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const userId = await requireUserId();
    return { ok: true, data: await fn(userId) };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, error: error.message, code: error.code };
    if (error instanceof ZodError) {
      return {
        ok: false,
        error: error.issues[0]?.message ?? "Invalid input",
        code: "INVALID",
      };
    }
    console.error(error);
    return {
      ok: false,
      error: "Something went wrong. Please try again.",
      code: "INTERNAL",
    };
  }
}
