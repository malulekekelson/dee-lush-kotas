import { getDb } from "@/db/client";
import { ensureIngredient, listIngredients } from "@/db/menu";
import { adminHandler } from "@/lib/server/admin";
import { json, parseBody } from "@/lib/server/http";
import { nameSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = adminHandler(async () => json({ ingredients: await listIngredients(await getDb()) }));

export const POST = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, nameSchema);
  if (!parsed.ok) return parsed.response;
  const id = await ensureIngredient(await getDb(), parsed.data.name);
  return json({ id }, 201);
});
