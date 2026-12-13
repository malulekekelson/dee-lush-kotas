import { getDb } from "@/db/client";
import { deleteExpense, updateExpense } from "@/db/sales";
import { adminHandler, type IdParams } from "@/lib/server/admin";
import { fail, json, parseBody, parseId } from "@/lib/server/http";
import { expenseSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const PATCH = adminHandler(async (req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id) return fail(404, "Expense not found.");
  const parsed = await parseBody(req, expenseSchema);
  if (!parsed.ok) return parsed.response;
  const expense = await updateExpense(await getDb(), id, parsed.data);
  if (!expense) return fail(404, "Expense not found — it may have been deleted.");
  return json({ expense });
});

export const DELETE = adminHandler(async (_req: Request, ctx: IdParams) => {
  const id = parseId((await ctx.params).id);
  if (!id || !(await deleteExpense(await getDb(), id))) return fail(404, "Expense not found.");
  return json({ ok: true });
});
