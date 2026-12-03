import { getDb } from "@/db/client";
import { dailySummary } from "@/db/orders";
import { sastClock } from "@/lib/hours";
import { adminHandler } from "@/lib/server/admin";
import { fail, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Daily metrics for a SAST calendar day (default: today). */
export const GET = adminHandler(async (req: Request) => {
  const date = new URL(req.url).searchParams.get("date") ?? sastClock().date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(400, "Invalid date.");
  return json(await dailySummary(await getDb(), date));
});
