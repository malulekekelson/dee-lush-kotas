import { Storefront } from "@/components/storefront/Storefront";
import { getEnv } from "@/db/client";
import { loadMenu } from "@/db/menu";
import { loadShopInfo } from "@/db/settings";
import type { ShopInfo } from "@/lib/types";

// Availability and open/closed status must always be live.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const env = await getEnv();
  const [menu, info] = await Promise.all([loadMenu(env.DB, env.MEDIA_BASE_URL), loadShopInfo(env.DB)]);
  const shop: ShopInfo = {
    status: info.status,
    hours: info.hours,
    deliveryEnabled: info.deliveryEnabled,
    deliveryFeeCents: info.deliveryFeeCents,
    maxSauces: info.maxSauces,
    maxSpices: info.maxSpices,
    onlinePaymentsEnabled: info.onlinePaymentsEnabled,
    address: info.address,
    deliveryArea: info.deliveryArea,
  };
  return <Storefront initialMenu={menu} initialShop={shop} />;
}
