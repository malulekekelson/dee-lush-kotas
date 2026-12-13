// Shared, client-safe types (no server imports here).

export type OverrideMode = "auto" | "open" | "closed" | "busy";
export type Fulfillment = "collection" | "delivery";
export type PaymentMethod = "paystack" | "cash";
export type PaymentStatus = "unpaid" | "pending_cash" | "paid" | "failed";
export type OrderStatus = "pending_payment" | "received" | "preparing" | "ready" | "completed" | "cancelled";

export interface OperatingHours {
  dayOfWeek: number; // 0 = Sunday
  openTime: string; // "HH:MM"
  closeTime: string; // "HH:MM"
  isClosed: boolean;
}

export interface ShopSettings {
  overrideMode: OverrideMode;
  busyMessage: string;
  acceptPreorders: boolean;
  deliveryEnabled: boolean;
  deliveryFeeCents: number;
  maxSauces: number;
  maxSpices: number;
  /** Online (card) payments offered at checkout. Off = cash in person only. */
  onlinePaymentsEnabled: boolean;
  /** Where customers collect, shown on the storefront. */
  address: string;
  /** Where delivery is offered, e.g. "Molware Estate". Empty = no named area. */
  deliveryArea: string;
}

export interface ShopStatus {
  state: "open" | "closed" | "busy";
  /** "now": order for immediate prep, "preorder": order now, prepared when we open, "unavailable": no ordering. */
  orderMode: "now" | "preorder" | "unavailable";
  headline: string;
  detail: string;
  isWithinHours: boolean;
  todayHours: string;
}

export interface ShopInfo {
  status: ShopStatus;
  hours: OperatingHours[];
  deliveryEnabled: boolean;
  deliveryFeeCents: number;
  maxSauces: number;
  maxSpices: number;
  onlinePaymentsEnabled: boolean;
  address: string;
  deliveryArea: string;
}

export interface MenuIngredient {
  id: number;
  name: string;
  removable: boolean;
  /** Out of order either globally or on this item. */
  outOfOrder: boolean;
  outOfOrderScope: "global" | "item" | null;
}

export interface MenuItem {
  id: number;
  slug: string;
  name: string;
  categoryId: string;
  description: string;
  priceCents: number;
  imageKey: string | null;
  imageUrl: string | null;
  saucesEnabled: boolean;
  spicesEnabled: boolean;
  extrasEnabled: boolean;
  /** Admin toggle. */
  isAvailable: boolean;
  /** False when unavailable or a non-removable ingredient is out of order. */
  orderable: boolean;
  unavailableReason: string | null;
  sortOrder: number;
  ingredients: MenuIngredient[];
}

export interface Sauce {
  id: number;
  name: string;
  isAvailable: boolean;
}

/** Free spice sprinkled on an item (same shape as a sauce). */
export type Spice = Sauce;

export interface Extra {
  id: number;
  name: string;
  priceCents: number;
  ingredientId: number | null;
  /** Admin toggle. */
  isEnabled: boolean;
  /** Enabled and its linked ingredient (if any) is in stock. */
  isAvailable: boolean;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

export interface Menu {
  categories: Category[];
  items: MenuItem[];
  sauces: Sauce[];
  spices: Spice[];
  extras: Extra[];
}

/** One customised line in the cart, as sent to the server. */
export interface CartLineInput {
  menuItemId: number;
  quantity: number;
  sauceIds: number[];
  spiceIds: number[];
  removedIngredientIds: number[];
  extraIds: number[];
  notes?: string;
}

export interface PricedLine {
  menuItemId: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  sauces: string[];
  spices: string[];
  removed: string[];
  outOfOrder: string[];
  extras: { name: string; priceCents: number }[];
  notes: string | null;
}

export interface Quote {
  lines: PricedLine[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
}

export interface PublicOrderItem {
  name: string;
  quantity: number;
  lineTotalCents: number;
  sauces: string[];
  spices: string[];
  removed: string[];
  extras: { name: string; priceCents: number }[];
  notes: string | null;
}

export interface PublicOrder {
  code: string;
  firstName: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfillment: Fulfillment;
  isPreorder: boolean;
  totalCents: number;
  subtotalCents: number;
  deliveryFeeCents: number;
  createdAt: string;
  items: PublicOrderItem[];
  /** Present only while an online payment is outstanding. */
  paymentUrl: string | null;
}

export interface AdminOrder extends Omit<PublicOrder, "firstName" | "paymentUrl"> {
  id: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  deliveryAddress: string | null;
  notes: string | null;
  cashChangeForCents: number | null;
  paystackReference: string | null;
  paidAt: string | null;
  updatedAt: string;
  items: (PublicOrderItem & { outOfOrder?: string[] })[];
}

export interface DailySummary {
  date: string;
  totalOrders: number;
  activeOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  paystackOrders: number;
  paystackRevenueCents: number;
  cashOrders: number;
  cashTotalCents: number;
  cashCollectedCents: number;
  awaitingPayment: number;
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  received: "Received",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  pending_cash: "Pending Cash",
  paid: "Paid",
  failed: "Payment failed",
};

/** Allowed one-tap transitions in the kitchen. */
export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  received: "preparing",
  preparing: "ready",
  ready: "completed",
};

export const CANCELLABLE: OrderStatus[] = ["pending_payment", "received", "preparing", "ready"];

// ---------------------------------------------------------------------------
// Sales book
// ---------------------------------------------------------------------------

export type SalePaymentMethod = "cash" | "card" | "eft" | "online" | "other";
export type ExpensePaymentMethod = Exclude<SalePaymentMethod, "online">;

export const SALE_PAYMENT_LABEL: Record<SalePaymentMethod, string> = {
  cash: "Cash",
  card: "Card machine",
  eft: "EFT / transfer",
  online: "Paid online",
  other: "Other",
};

export interface SaleItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Sale {
  id: number;
  soldAt: string;
  source: "manual" | "order";
  /** Website order code when the sale came from an online order. */
  orderCode: string | null;
  paymentMethod: SalePaymentMethod;
  items: SaleItem[];
  totalCents: number;
  customerName: string | null;
  note: string | null;
}

export interface Expense {
  id: number;
  spentAt: string;
  description: string;
  amountCents: number;
  paymentMethod: ExpensePaymentMethod;
  note: string | null;
}

/** Loose shape of JSON bodies returned by our API routes (success payloads plus error fields). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ApiBody = { error?: string; errors?: string[]; fieldErrors?: Record<string, string>; [key: string]: any };
