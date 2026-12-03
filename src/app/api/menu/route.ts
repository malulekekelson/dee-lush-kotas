import { getEnv } from "@/db/client";
import { loadMenu } from "@/db/menu";
import { handler, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Public menu with live availability ("Out of Order" resolved). */
export const GET = handler(async () => {
  const env = await getEnv();
  const menu = await loadMenu(env.DB, env.MEDIA_BASE_URL);
  return json(menu);
});
