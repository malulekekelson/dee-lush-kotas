import { cookies } from "next/headers";
import { z } from "zod";
import { getEnv } from "@/db/client";
import {
  clearLoginFailures,
  createSessionToken,
  isAdminSlug,
  loginBlocked,
  recordLoginFailure,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyPasscode,
} from "@/lib/server/auth";
import { clientIp, fail, handler, isSameOrigin, json, notFound, parseBody } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const schema = z.object({ slug: z.string().max(200), passcode: z.string().min(1).max(200) });

export const POST = handler(async (req: Request) => {
  if (!isSameOrigin(req)) return notFound();

  const parsed = await parseBody(req, schema, 4 * 1024);
  if (!parsed.ok) return notFound();

  const env = await getEnv();
  // Without the secret path the endpoint behaves as if it doesn't exist.
  if (!isAdminSlug(env, parsed.data.slug)) return notFound();

  const ip = clientIp(req);
  if (await loginBlocked(env.DB, ip)) return fail(429, "Too many attempts. Try again in 15 minutes.");

  const ok = await verifyPasscode(parsed.data.passcode, env.ADMIN_PASSCODE_HASH);
  if (!ok) {
    await recordLoginFailure(env.DB, ip);
    return fail(401, "Incorrect passcode.");
  }

  await clearLoginFailures(env.DB, ip);
  const token = await createSessionToken(env);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(req));
  return json({ ok: true });
});
