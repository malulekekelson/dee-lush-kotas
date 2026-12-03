import { getDb } from "@/db/client";
import { createSauce } from "@/db/menu";
import { adminHandler } from "@/lib/server/admin";
import { fail, json, parseBody } from "@/lib/server/http";
import { nameSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, nameSchema);
  if (!parsed.ok) return parsed.response;
  try {
    await createSauce(await getDb(), parsed.data.name);
  } catch (err) {
    if (String(err).includes("UNIQUE")) return fail(409, "That sauce already exists.");
    throw err;
  }
  return json({ ok: true }, 201);
});
