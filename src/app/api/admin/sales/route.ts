import { getDb } from "@/db/client";
import { createSale, listExpenses, listSales } from "@/db/sales";
import { sastDayBounds } from "@/lib/hours";
import { adminHandler } from "@/lib/server/admin";
import { json, parseBody, validate } from "@/lib/server/http";
import { saleSchema, salesRangeSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Sales book for a date range (SAST days, inclusive): every sale and every expense. */
export const GET = adminHandler(async (req: Request) => {
  const url = new URL(req.url);
  const parsed = validate(salesRangeSchema, { from: url.searchParams.get("from"), to: url.searchParams.get("to") });
  if (!parsed.ok) return parsed.response;
  const start = sastDayBounds(parsed.data.from).start;
  const end = sastDayBounds(parsed.data.to).end;
  const db = await getDb();
  const [sales, expenses] = await Promise.all([listSales(db, start, end), listExpenses(db, start, end)]);
  return json({ sales, expenses });
});

/** Record a sale by hand (in person, phone order, anything not placed on the website). */
export const POST = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, saleSchema);
  if (!parsed.ok) return parsed.response;
  return json({ sale: await createSale(await getDb(), parsed.data) }, 201);
});
