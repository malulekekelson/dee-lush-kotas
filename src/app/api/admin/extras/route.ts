import { getDb } from "@/db/client";
import { createExtra } from "@/db/menu";
import { adminHandler } from "@/lib/server/admin";
import { fail, json, parseBody } from "@/lib/server/http";
import { extraCreateSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, extraCreateSchema);
  if (!parsed.ok) return parsed.response;
  try {
    await createExtra(await getDb(), parsed.data);
  } catch (err) {
    if (String(err).includes("UNIQUE")) return fail(409, "An add-on with that name already exists.");
    throw err;
  }
  return json({ ok: true }, 201);
});
