import type { ErrorCode } from "@/lib/result";

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthenticated = () => new AppError("UNAUTHENTICATED", "Please sign in to continue.");
export const forbidden = (message = "You don't have permission to do that.") => new AppError("FORBIDDEN", message);
export const notFound = (what = "That item") => new AppError("NOT_FOUND", `${what} could not be found.`);
export const invalid = (message: string) => new AppError("INVALID", message);
export const conflict = (message: string) => new AppError("CONFLICT", message);
