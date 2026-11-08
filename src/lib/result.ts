/** Shape returned by every server action, so the client can roll back on failure. */
export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string; code: ErrorCode };

export type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "CONFLICT" | "INTERNAL";
