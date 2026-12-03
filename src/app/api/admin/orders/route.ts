import { z } from "zod";
import { getDb } from "@/db/client";
import { listAdminOrders } from "@/db/orders";
import { sastClock } from "@/lib/hours";
import { adminHandler } from "@/lib/server/admin";
import { json, validate } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  status: z.enum(["active", "all", "pending_payment", "received", "preparing", "ready", "completed", "cancelled"]).default("active"),
  payment: z.enum(["all", "paystack", "cash"]).default("all"),
});

export const GET = adminHandler(async (req: Request) => {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = validate(querySchema, params);
  if (!parsed.ok) return parsed.response;
  const orders = await listAdminOrders(await getDb(), {
    date: parsed.data.date ?? sastClock().date,
    status: parsed.data.status,
    payment: parsed.data.payment,
  });
  return json({ orders });
});
