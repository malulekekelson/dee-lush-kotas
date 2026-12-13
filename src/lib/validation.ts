import { z } from "zod";
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from "./pricing";

const id = z.number().int().positive();
const ids = z.array(id).max(30);

/** South African phone number, normalised to 0XXXXXXXXX. */
export const saPhone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s()-]/g, ""))
  .refine((s) => /^(\+27|27|0)[1-9]\d{8}$/.test(s), "Enter a valid South African phone number, e.g. 063 539 9448.")
  .transform((s) => "0" + s.replace(/^(\+27|27|0)/, ""));

export const cartLineSchema = z.object({
  menuItemId: id,
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  sauceIds: ids.default([]),
  spiceIds: ids.default([]),
  removedIngredientIds: ids.default([]),
  extraIds: ids.default([]),
  notes: z.string().trim().max(200).optional(),
});

export const cartSchema = z.array(cartLineSchema).min(1, "Your cart is empty.").max(MAX_CART_LINES);

export const quoteSchema = z.object({
  lines: cartSchema,
  fulfillment: z.enum(["collection", "delivery"]).default("collection"),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => (s ? s : null));

export const createOrderSchema = z
  .object({
    lines: cartSchema,
    customerName: z.string().trim().min(2, "Please enter your name.").max(80),
    customerPhone: saPhone,
    customerEmail: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((s) => (s ? s.toLowerCase() : null))
      .refine((s) => s === null || z.email().safeParse(s).success, "Enter a valid email address."),
    fulfillment: z.enum(["collection", "delivery"]),
    deliveryAddress: optionalText(160),
    notes: optionalText(300),
    paymentMethod: z.enum(["paystack", "cash"]),
    cashChangeForCents: z.number().int().min(0).max(500_000).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.fulfillment === "delivery" && !v.deliveryAddress) {
      ctx.addIssue({ code: "custom", path: ["deliveryAddress"], message: "Please add your delivery address." });
    }
    if (v.paymentMethod === "paystack" && !v.customerEmail) {
      ctx.addIssue({ code: "custom", path: ["customerEmail"], message: "An email address is required for online payment receipts." });
    }
  });
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const ORDER_CODE_PATTERN = /^DLK-[A-HJ-NP-Z2-9]{6}$/;

/** "Find my order": phone number plus the first name used on the order. */
export const orderLookupSchema = z.object({
  phone: saPhone,
  name: z.string().trim().min(1, "Enter the name you ordered with.").max(80),
});

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const loginSchema = z.object({ passcode: z.string().min(1).max(200) });

export const orderStatusSchema = z.object({
  status: z.enum(["preparing", "ready", "completed", "cancelled"]),
});

export const availabilitySchema = z.object({ isAvailable: z.boolean() });
export const outOfOrderSchema = z.object({ isOutOfOrder: z.boolean() });
export const nameSchema = z.object({ name: z.string().trim().min(1).max(60) });

const priceCents = z.number().int().min(0).max(1_000_000);

export const extraCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  priceCents,
  ingredientId: id.nullable().default(null),
});

export const extraPatchSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  priceCents: priceCents.optional(),
  isEnabled: z.boolean().optional(),
  ingredientId: id.nullable().optional(),
});

export const menuItemSchema = z.object({
  name: z.string().trim().min(2, "Name is required.").max(80),
  categoryId: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,30}$/, "Category id must be 2–30 lowercase letters, digits or dashes."),
  categoryName: z.string().trim().max(40).optional(),
  description: z.string().trim().max(400).default(""),
  priceCents: priceCents.refine((n) => n > 0, "Price must be more than R0."),
  saucesEnabled: z.boolean(),
  spicesEnabled: z.boolean().default(true),
  extrasEnabled: z.boolean(),
  isAvailable: z.boolean(),
  sortOrder: z.number().int().min(0).max(999).default(0),
  ingredients: z
    .array(z.object({ name: z.string().trim().min(1).max(40), removable: z.boolean() }))
    .max(25),
});

export const menuItemPatchSchema = z.object({ isAvailable: z.boolean() });

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24h).");

export const settingsSchema = z.object({
  overrideMode: z.enum(["auto", "open", "closed", "busy"]).optional(),
  busyMessage: z.string().trim().max(160).optional(),
  acceptPreorders: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  deliveryFeeCents: priceCents.optional(),
  maxSauces: z.number().int().min(1).max(5).optional(),
  maxSpices: z.number().int().min(1).max(5).optional(),
  onlinePaymentsEnabled: z.boolean().optional(),
  address: z.string().trim().min(3, "Enter the shop address.").max(120).optional(),
  deliveryArea: z.string().trim().max(60).optional(),
  hours: z
    .array(
      z
        .object({ dayOfWeek: z.number().int().min(0).max(6), openTime: hhmm, closeTime: hhmm, isClosed: z.boolean() })
        .refine((h) => h.isClosed || h.openTime < h.closeTime, "Closing time must be after opening time."),
    )
    .max(7)
    .optional(),
});

// ---------------------------------------------------------------------------
// Sales book
// ---------------------------------------------------------------------------

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");
export const salesRangeSchema = z
  .object({ from: ymd, to: ymd })
  .refine((r) => r.from <= r.to, "The start date must be before the end date.")
  .refine((r) => Date.parse(r.to) - Date.parse(r.from) <= 400 * 86_400_000, "Pick a range of a year or less.");

/** A moment in time; must be in the past (allowing a little clock drift) and not absurdly old. */
const when = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), "Enter a valid date and time.")
  .transform((s) => new Date(s).toISOString())
  .refine((s) => s > "2024-01-01" && Date.parse(s) < Date.now() + 15 * 60_000, "The date can't be in the future.");

const bookText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((s) => s || null);

const money = z.number().int().min(0).max(10_000_000);

export const saleSchema = z.object({
  soldAt: when,
  paymentMethod: z.enum(["cash", "card", "eft", "online", "other"]),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Every line needs a name.").max(80),
        quantity: z.number().int().min(1).max(999),
        unitPriceCents: money,
      }),
    )
    .min(1, "Add at least one item.")
    .max(60),
  customerName: bookText(80),
  note: bookText(300),
});
export type SaleInput = z.infer<typeof saleSchema>;

export const expenseSchema = z.object({
  spentAt: when,
  description: z.string().trim().min(1, "Say what the money was spent on.").max(120),
  amountCents: money.min(1, "Enter an amount."),
  paymentMethod: z.enum(["cash", "card", "eft", "other"]),
  note: bookText(300),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;
