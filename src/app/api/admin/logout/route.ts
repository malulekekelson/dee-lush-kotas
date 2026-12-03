import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/server/auth";
import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  (await cookies()).set(SESSION_COOKIE, "", { ...sessionCookieOptions(req), maxAge: 0 });
  return json({ ok: true });
}
