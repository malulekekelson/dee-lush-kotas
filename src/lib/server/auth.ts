import { cookies } from "next/headers";
import { getEnv } from "@/db/client";
import { isSameOrigin, notFound as notFoundResponse } from "./http";

// Admin authentication.
//  - The passcode is verified against ADMIN_PASSCODE_HASH (PBKDF2-SHA256) — the passcode itself is
//    never stored or shipped to the browser.
//  - A successful login sets a signed, HttpOnly, SameSite=Lax, Secure session cookie.
//  - The signing key mixes SESSION_SECRET with the passcode hash, so rotating either secret
//    immediately invalidates every existing session.

export const SESSION_COOKIE = "dlk_s";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
const MAX_PBKDF2_ITERATIONS = 100_000; // Workers runtime limit

const enc = new TextEncoder();

function b64urlEncode(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPasscode(passcode: string, stored: string | undefined): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > MAX_PBKDF2_ITERATIONS) return false;
  let salt: Uint8Array<ArrayBuffer>, expected: Uint8Array;
  try {
    salt = b64urlDecode(parts[2]);
    expected = b64urlDecode(parts[3]);
  } catch {
    return false;
  }
  const key = await crypto.subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, expected.length * 8);
  return constantTimeEqual(new Uint8Array(bits), expected);
}

async function signingKey(env: CloudflareEnv): Promise<CryptoKey | null> {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32 || !env.ADMIN_PASSCODE_HASH) return null;
  return crypto.subtle.importKey(
    "raw",
    enc.encode(`${env.SESSION_SECRET}|${env.ADMIN_PASSCODE_HASH}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(env: CloudflareEnv): Promise<string> {
  const key = await signingKey(env);
  if (!key) throw new Error("Admin auth is not configured (SESSION_SECRET / ADMIN_PASSCODE_HASH).");
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000;
  const nonce = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
  const payload = `v1.${exp}.${nonce}`;
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return `${payload}.${b64urlEncode(sig)}`;
}

export async function verifySessionToken(env: CloudflareEnv, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const key = await signingKey(env);
  if (!key) return false;
  try {
    return await crypto.subtle.verify("HMAC", key, b64urlDecode(parts[3]), enc.encode(parts.slice(0, 3).join(".")));
  } catch {
    return false;
  }
}

/** True when the hidden admin path is configured and matches. */
export function isAdminSlug(env: CloudflareEnv, slug: string): boolean {
  const expected = env.ADMIN_PATH_SLUG?.trim();
  if (!expected || expected.length < 6) return false; // admin disabled until a proper slug is set
  return constantTimeEqual(enc.encode(slug), enc.encode(expected));
}

export async function isAdminSession(): Promise<boolean> {
  const env = await getEnv();
  const jar = await cookies();
  return verifySessionToken(env, jar.get(SESSION_COOKIE)?.value);
}

export function sessionCookieOptions(req: Request) {
  const { protocol, hostname } = new URL(req.url);
  const local = protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: !local,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

/**
 * Guard for /api/admin/* route handlers. Returns a Response to send back when the request
 * must be rejected, or null when it may proceed. Unauthenticated requests get a plain 404 so
 * the endpoints don't advertise themselves.
 */
export async function guardAdmin(req: Request): Promise<Response | null> {
  if (!(await isAdminSession())) return notFoundResponse();
  if (req.method !== "GET" && req.method !== "HEAD") {
    // Defence in depth on top of SameSite=Lax: mutations must come from our own origin.
    if (!isSameOrigin(req)) return notFoundResponse();
  }
  return null;
}

// ---------------------------------------------------------------------------
// Login throttling (per IP): 5 failures per 15 minutes.
// ---------------------------------------------------------------------------

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function loginBlocked(db: D1Database, ip: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT failures, window_start FROM admin_login_attempts WHERE ip = ?")
    .bind(ip)
    .first<{ failures: number; window_start: string }>();
  if (!row) return false;
  if (Date.now() - Date.parse(row.window_start) > WINDOW_MS) return false;
  return row.failures >= MAX_FAILURES;
}

export async function recordLoginFailure(db: D1Database, ip: string) {
  const now = new Date();
  const windowFloor = new Date(now.getTime() - WINDOW_MS).toISOString();
  await db
    .prepare(
      `INSERT INTO admin_login_attempts (ip, failures, window_start) VALUES (?, 1, ?)
       ON CONFLICT (ip) DO UPDATE SET
         failures = CASE WHEN admin_login_attempts.window_start < ? THEN 1 ELSE admin_login_attempts.failures + 1 END,
         window_start = CASE WHEN admin_login_attempts.window_start < ? THEN excluded.window_start ELSE admin_login_attempts.window_start END`,
    )
    .bind(ip, now.toISOString(), windowFloor, windowFloor)
    .run();
}

export async function clearLoginFailures(db: D1Database, ip: string) {
  await db.prepare("DELETE FROM admin_login_attempts WHERE ip = ?").bind(ip).run();
}
