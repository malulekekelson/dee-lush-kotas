"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { BRAND } from "@/lib/brand";
import { formatZAR, randsToCents } from "@/lib/money";
import { priceCart } from "@/lib/pricing";
import { rememberOrder } from "@/lib/recent-orders";
import type { ApiBody, Fulfillment, Menu, PaymentMethod, PricedLine, Quote, ShopInfo } from "@/lib/types";
import { toInput, useCart, type CartLine } from "./cart";

type Step = "cart" | "checkout";

interface LineView {
  line: CartLine;
  priced: PricedLine | null;
  error: string | null;
}

const CHECKOUT_KEY = "dlk-checkout-v1";

export function CartSheet({ open, onClose, menu, shop }: { open: boolean; onClose: () => void; menu: Menu; shop: ShopInfo }) {
  const cart = useCart();
  const router = useRouter();
  const [step, setStep] = useState<Step>("cart");

  // Checkout form
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [fulfillment, setFulfillment] = useState<Fulfillment>("collection");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const onlineOk = shop.onlinePaymentsEnabled;
  const [payment, setPayment] = useState<PaymentMethod>(onlineOk ? "paystack" : "cash");
  const [changeFor, setChangeFor] = useState("");

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Remember contact details on this device for next time.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CHECKOUT_KEY) ?? "{}") as Record<string, string>;
      if (saved.name) setName(saved.name);
      if (saved.phone) setPhone(saved.phone);
      if (saved.email) setEmail(saved.email);
      if (saved.address) setAddress(saved.address);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!open) setStep("cart");
  }, [open]);

  // If online payments get switched off while the page is open, fall back to cash.
  useEffect(() => {
    if (!onlineOk && payment === "paystack") setPayment("cash");
  }, [onlineOk, payment]);

  // Client-side estimate per line (the server recalculates everything at checkout).
  const views: LineView[] = useMemo(
    () =>
      cart.lines.map((line) => {
        const r = priceCart(menu, [toInput(line)], {
          fulfillment: "collection",
          deliveryFeeCents: 0,
          maxSauces: shop.maxSauces,
          maxSpices: shop.maxSpices,
        });
        return r.ok ? { line, priced: r.quote.lines[0], error: null } : { line, priced: null, error: r.errors[0] };
      }),
    [cart.lines, menu, shop.maxSauces, shop.maxSpices],
  );
  const hasInvalid = views.some((v) => v.error);
  const estimate = views.reduce((s, v) => s + (v.priced?.lineTotalCents ?? 0), 0);
  const canOrder = shop.status.orderMode !== "unavailable";

  // Authoritative quote from the server whenever the checkout step is shown or fulfillment changes.
  useEffect(() => {
    if (!open || step !== "checkout" || cart.lines.length === 0) return;
    const ctrl = new AbortController();
    setQuote(null);
    setQuoteError(null);
    fetch("/api/orders/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines: cart.lines.map(toInput), fulfillment }),
      signal: ctrl.signal,
    })
      .then(async (res) => {
        const body = (await res.json()) as ApiBody;
        if (res.ok) setQuote(body.quote as Quote);
        else setQuoteError((body.errors as string[]) ?? [body.error ?? "Couldn't price your order."]);
      })
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setQuoteError(["Network problem — check your connection."]);
      });
    return () => ctrl.abort();
  }, [open, step, cart.lines, fulfillment]);

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});
    const changeCents = changeFor.trim() ? randsToCents(changeFor) : null;
    if (payment === "cash" && changeFor.trim() && changeCents === null) {
      setFieldErrors({ cashChangeForCents: "Enter an amount like 100 or 200." });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: cart.lines.map(toInput),
          customerName: name,
          customerPhone: phone,
          customerEmail: email || undefined,
          fulfillment,
          deliveryAddress: fulfillment === "delivery" ? address : undefined,
          notes: notes || undefined,
          paymentMethod: payment,
          cashChangeForCents: payment === "cash" ? changeCents : null,
        }),
      });
      const body = (await res.json()) as ApiBody;
      if (!res.ok) {
        setFieldErrors(body.fieldErrors ?? {});
        setSubmitError(body.error ?? "Couldn't place your order.");
        if (body.errors) setQuoteError(body.errors);
        return;
      }
      localStorage.setItem(CHECKOUT_KEY, JSON.stringify({ name, phone, email, address }));
      rememberOrder(body.code as string);
      cart.clear();
      if (body.paymentUrl) {
        window.location.assign(body.paymentUrl as string);
      } else {
        onClose();
        router.push(`/order/${body.code}`);
      }
    } catch {
      setSubmitError("Network problem — your order was not placed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const fieldError = (k: string) => fieldErrors[k] && <p className="mt-1 text-sm text-bad">{fieldErrors[k]}</p>;

  if (cart.lines.length === 0) {
    return (
      <Sheet open={open} onClose={onClose} title="Your order">
        <div className="py-12 text-center text-muted">
          <p className="text-4xl">🍞</p>
          <p className="mt-3">Your cart is empty — add a kota!</p>
        </div>
      </Sheet>
    );
  }

  if (step === "cart") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="Your order"
        footer={
          <div className="space-y-3">
            <div className="flex justify-between text-lg">
              <span className="text-muted">Subtotal</span>
              <span className="font-bold">{formatZAR(estimate)}</span>
            </div>
            {!canOrder && <p className="text-sm text-bad">{shop.status.detail}</p>}
            <button className="btn-gold w-full" disabled={hasInvalid || !canOrder} onClick={() => setStep("checkout")}>
              {shop.status.orderMode === "preorder" ? "Checkout (pre-order)" : "Checkout"}
            </button>
          </div>
        }
      >
        <ul className="divide-y divide-coal-3">
          {views.map(({ line, priced, error }) => {
            const item = menu.items.find((i) => i.id === line.menuItemId);
            return (
              <li key={line.key} className="py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{item?.name ?? "Unavailable item"}</p>
                    {priced && <LineDetails line={priced} />}
                    {error && <p className="mt-1 text-sm text-bad">{error}</p>}
                  </div>
                  <p className="shrink-0 font-semibold">{priced ? formatZAR(priced.lineTotalCents) : "—"}</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex items-center rounded-lg border border-coal-3 bg-coal-2 text-sm">
                    <button className="px-3 py-1.5" onClick={() => cart.setQuantity(line.key, line.quantity - 1)} aria-label="Decrease">
                      −
                    </button>
                    <span className="w-6 text-center">{line.quantity}</span>
                    <button className="px-3 py-1.5" onClick={() => cart.setQuantity(line.key, line.quantity + 1)} aria-label="Increase">
                      +
                    </button>
                  </div>
                  <button className="text-sm text-muted underline-offset-2 hover:text-bad hover:underline" onClick={() => cart.remove(line.key)}>
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Checkout"
      footer={
        <div className="space-y-3">
          {quote && (
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span>{formatZAR(quote.subtotalCents)}</span>
              </div>
              {fulfillment === "delivery" && (
                <div className="flex justify-between text-muted">
                  <span>Delivery</span>
                  <span>{quote.deliveryFeeCents ? formatZAR(quote.deliveryFeeCents) : "Free"}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold text-cream">
                <span>Total</span>
                <span className="text-gold">{formatZAR(quote.totalCents)}</span>
              </div>
            </div>
          )}
          {submitError && <p className="text-sm text-bad">{submitError}</p>}
          <button form="checkout-form" className="btn-gold w-full" disabled={submitting || !quote || !!quoteError}>
            {submitting
              ? "Placing order…"
              : payment === "paystack"
                ? `Pay ${quote ? formatZAR(quote.totalCents) : ""} with Paystack`
                : "Place order · pay cash"}
          </button>
          <p className="text-center text-xs text-muted">
            By placing your order you agree to our{" "}
            <Link href="/terms" target="_blank" className="text-gold hover:underline">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/refunds" target="_blank" className="text-gold hover:underline">
              Refund &amp; Cancellation Policy
            </Link>
            .
          </p>
        </div>
      }
    >
      <form id="checkout-form" onSubmit={placeOrder} className="space-y-5" noValidate>
        <button type="button" className="text-sm text-gold hover:underline" onClick={() => setStep("cart")}>
          ← Back to cart
        </button>

        {shop.status.orderMode === "preorder" && (
          <p className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
            <strong>Pre-order:</strong> {shop.status.detail}
          </p>
        )}
        {shop.status.state === "busy" && (
          <p className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">{shop.status.detail}</p>
        )}
        {quoteError && (
          <div className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-bad">
            {quoteError.map((e) => (
              <p key={e}>{e}</p>
            ))}
            <button type="button" className="mt-2 underline" onClick={() => setStep("cart")}>
              Review cart
            </button>
          </div>
        )}

        <div>
          <label className="label" htmlFor="c-name">Name</label>
          <input id="c-name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
          {fieldError("customerName")}
        </div>
        <div>
          <label className="label" htmlFor="c-phone">Phone number</label>
          <input id="c-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="063 123 4567" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          {fieldError("customerPhone")}
        </div>

        <fieldset>
          <legend className="label">How do you want it?</legend>
          <div className="grid grid-cols-2 gap-2">
            <RadioCard name="fulfillment" checked={fulfillment === "collection"} onChange={() => setFulfillment("collection")} title="Collection" sub={shop.address} />
            <RadioCard
              name="fulfillment"
              checked={fulfillment === "delivery"}
              onChange={() => setFulfillment("delivery")}
              disabled={!shop.deliveryEnabled}
              title="Delivery"
              sub={shop.deliveryEnabled ? `${shop.deliveryArea ? `${shop.deliveryArea} only` : "To your door"}${shop.deliveryFeeCents ? ` · ${formatZAR(shop.deliveryFeeCents)}` : ""}` : "Unavailable today"}
            />
          </div>
          {fulfillment === "delivery" && (
            <div className="mt-3">
              <label className="label" htmlFor="c-addr">{shop.deliveryArea ? `Unit / house number in ${shop.deliveryArea}` : "Delivery address"}</label>
              <input
                id="c-addr"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={shop.deliveryArea ? "e.g. Unit 14, Block C" : "House number, street, landmark"}
              />
              {fieldError("deliveryAddress")}
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend className="label">Payment</legend>
          <div className="grid grid-cols-2 gap-2">
            <RadioCard
              name="payment"
              checked={payment === "paystack"}
              onChange={() => setPayment("paystack")}
              disabled={!onlineOk}
              title="Pay online"
              sub={onlineOk ? "Card via Paystack" : "Back soon"}
            />
            <RadioCard name="payment" checked={payment === "cash"} onChange={() => setPayment("cash")} title="Cash in person" sub={fulfillment === "delivery" ? "Pay the driver" : "Pay when you collect"} />
          </div>
          {!onlineOk && (
            <p className="mt-3 rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-gold-soft">
              💳 Online payment is temporarily unavailable — it will be back soon. For now, please pay cash
              {fulfillment === "delivery" ? " to the driver" : " when you collect"}.
            </p>
          )}
          {payment === "paystack" && (
            <div className="mt-3">
              <label className="label" htmlFor="c-email">Email (for your receipt)</label>
              <input id="c-email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              {fieldError("customerEmail")}
            </div>
          )}
          {payment === "cash" && (
            <div className="mt-3">
              <label className="label" htmlFor="c-change">
                Need change? <span className="text-muted">(optional)</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-muted">I&apos;ll pay with R</span>
                <input id="c-change" inputMode="decimal" className="max-w-28" placeholder="200" value={changeFor} onChange={(e) => setChangeFor(e.target.value)} />
              </div>
              {quote && randsToCents(changeFor) !== null && randsToCents(changeFor)! > quote.totalCents && (
                <p className="mt-1 text-sm text-muted">Change due: {formatZAR(randsToCents(changeFor)! - quote.totalCents)}</p>
              )}
              {fieldError("cashChangeForCents")}
            </div>
          )}
        </fieldset>

        <div>
          <label className="label" htmlFor="c-notes">
            Order notes <span className="text-muted">(optional)</span>
          </label>
          <textarea id="c-notes" rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything we should know?" />
        </div>
      </form>
    </Sheet>
  );
}

function RadioCard({
  name,
  checked,
  onChange,
  title,
  sub,
  disabled,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  sub: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={`cursor-pointer rounded-xl border p-3 transition ${
        disabled ? "cursor-not-allowed opacity-50" : ""
      } ${checked ? "border-gold bg-gold/10" : "border-coal-3 bg-coal-2 hover:border-gold/50"}`}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} disabled={disabled} />
      <span className="block font-semibold">{title}</span>
      <span className="block text-xs text-muted">{sub}</span>
    </label>
  );
}

export function LineDetails({ line }: { line: { sauces: string[]; spices?: string[]; removed: string[]; extras: { name: string; priceCents: number }[]; notes: string | null; outOfOrder?: string[] } }) {
  const parts: string[] = [];
  if (line.sauces.length) parts.push(`Sauce: ${line.sauces.join(", ")}`);
  if (line.spices?.length) parts.push(`Spice: ${line.spices.join(", ")}`);
  if (line.removed.length) parts.push(`No ${line.removed.join(", no ").toLowerCase()}`);
  if (line.extras.length) parts.push(`+ ${line.extras.map((e) => e.name).join(", ")}`);
  return (
    <div className="mt-0.5 space-y-0.5 text-sm text-muted">
      {parts.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {line.outOfOrder && line.outOfOrder.length > 0 && <p className="text-bad">Out of order (left out): {line.outOfOrder.join(", ")}</p>}
      {line.notes && <p className="italic">“{line.notes}”</p>}
    </div>
  );
}
