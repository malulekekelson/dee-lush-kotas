import { getDb } from "@/db/client";
import { loadShopInfo, saveSettings } from "@/db/settings";
import { adminHandler } from "@/lib/server/admin";
import { json, parseBody } from "@/lib/server/http";
import { settingsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = adminHandler(async () => {
  const info = await loadShopInfo(await getDb());
  return json({ settings: info.settings, hours: info.hours, status: info.status });
});

/** Shop override (Open / Closed / Busy / Auto), pre-orders, delivery, sauces limit and hours. */
export const PUT = adminHandler(async (req: Request) => {
  const parsed = await parseBody(req, settingsSchema);
  if (!parsed.ok) return parsed.response;
  const { hours, ...settings } = parsed.data;
  const db = await getDb();
  await saveSettings(db, settings, hours);
  const info = await loadShopInfo(db);
  return json({ settings: info.settings, hours: info.hours, status: info.status });
});
