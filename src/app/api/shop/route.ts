import { getDb } from "@/db/client";
import { loadShopInfo } from "@/db/settings";
import { handler, json } from "@/lib/server/http";
import type { ShopInfo } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Live open/closed status (Africa/Johannesburg) + public shop settings. */
export const GET = handler(async () => {
  const { status, hours, deliveryEnabled, deliveryFeeCents, maxSauces, maxSpices, onlinePaymentsEnabled, address, deliveryArea } = await loadShopInfo(await getDb());
  const body: ShopInfo = { status, hours, deliveryEnabled, deliveryFeeCents, maxSauces, maxSpices, onlinePaymentsEnabled, address, deliveryArea };
  return json(body);
});
