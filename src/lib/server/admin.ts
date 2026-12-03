import { guardAdmin } from "./auth";
import { handler } from "./http";

/** Route handler wrapper for /api/admin/*: session + same-origin check, then uniform error handling. */
export function adminHandler<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return handler(async (req: Request, ctx: C) => {
    const rejected = await guardAdmin(req);
    if (rejected) return rejected;
    return fn(req, ctx);
  });
}

export type IdParams = { params: Promise<{ id: string }> };
