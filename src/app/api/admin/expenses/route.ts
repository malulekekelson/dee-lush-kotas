import { getDb } from "@/db/client";
import { createExpense } from "@/db/sales";
import { adminHandler } from "@/lib/server/admin";
import { json, parseBody } from "@/lib/server/http";
import { expenseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Record money spent (stock, gas, transport…). Listed together with sales via GET /api/admin/sales. */
export const POST = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, expenseSchema);
  if (!parsed.ok) return parsed.response;
  return json({ expense: await createExpense(await getDb(), parsed.data) }, 201);
});
