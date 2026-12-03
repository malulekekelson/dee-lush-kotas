import type { z } from "zod";
import { NotFoundError } from "@/db/menu";

const NO_STORE = { "Cache-Control": "no-store" };

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(data, { status, headers: { ...NO_STORE, ...headers } });
}

export function fail(status: number, error: string, extra: Record<string, unknown> = {}): Response {
  return json({ error, ...extra }, status);
}

export const notFound = () => fail(404, "Not found");

export type Parsed<T> = { ok: true; data: T } | { ok: false; response: Response };

export async function parseBody<S extends z.ZodType>(req: Request, schema: S, maxBytes = 64 * 1024): Promise<Parsed<z.infer<S>>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) return { ok: false, response: fail(413, "Request too large.") };
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > maxBytes) return { ok: false, response: fail(413, "Request too large.") };
    raw = JSON.parse(text);
  } catch {
    return { ok: false, response: fail(400, "Invalid JSON body.") };
  }
  return validate(schema, raw);
}

export function validate<S extends z.ZodType>(schema: S, raw: unknown): Parsed<z.infer<S>> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      fieldErrors[key] ??= issue.message;
    }
    const first = result.error.issues[0];
    return { ok: false, response: fail(400, first?.message ?? "Invalid request.", { fieldErrors }) };
  }
  return { ok: true, data: result.data };
}

/** Wraps a route handler with uniform error handling (never leaks stack traces). */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof NotFoundError) return fail(404, err.message);
      console.error("[api] unhandled error", err);
      return fail(500, "Something went wrong. Please try again.");
    }
  };
}

export function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}

/**
 * True when the browser-sent Origin matches the host the request was addressed to.
 * (Compares against the Host header: inside OpenNext, req.url can carry an internal origin.)
 * Requests without an Origin header (non-browser clients) are rejected when `requireOrigin`.
 */
export function isSameOrigin(req: Request, requireOrigin = true): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return !requireOrigin;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
