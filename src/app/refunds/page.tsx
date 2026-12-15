import type { Metadata } from "next";
import Link from "next/link";
import { ContactBlock, PolicyPage, Section } from "@/components/storefront/PolicyPage";
import { getDb } from "@/db/client";
import { loadShopInfo } from "@/db/settings";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Refund & Cancellation Policy · ${BRAND.name}` };

export default async function RefundsPage() {
  const shop = await loadShopInfo(await getDb());
  return (
    <PolicyPage
      title="Refund & Cancellation Policy"
      intro={`Our food is made fresh to order. This policy explains when you can cancel an order, what happens if something goes wrong, and how refunds are paid. It forms part of our Terms & Conditions.`}
    >
      <Section n={1} title="Cancelling your order">
        <p>
          You can cancel for free <strong className="text-cream">while your order still shows “Received”</strong> on your order page — that is, before
          we start preparing it. To cancel, WhatsApp or call us with your order code (for example DLK-7KQ2MX).
        </p>
        <p>
          Once your order shows <strong className="text-cream">“Preparing”</strong>, the food is being made specially for you and the order can no longer
          be cancelled or refunded, except as set out in section 3.
        </p>
        <p>Pre-orders placed while we are closed can be cancelled at any time before we open and start preparing them.</p>
      </Section>

      <Section n={2} title="If we cancel your order">
        <p>
          We may have to cancel an order — for example if an item has run out, we have to close unexpectedly, or we cannot deliver to your address. If
          we do, we will let you know and give you a <strong className="text-cream">full refund</strong> of anything you have paid.
        </p>
      </Section>

      <Section n={3} title="Wrong, missing or unsatisfactory food">
        <p>
          If an item is missing, you received the wrong item, or there is a problem with the quality of your food, please tell us{" "}
          <strong className="text-cream">on the same day</strong> — ideally within 2 hours of collection or delivery — with your order code and, where
          possible, a photo.
        </p>
        <p>We will check and, at your choice, either remake or replace the item, or refund you for it.</p>
        <p>
          We cannot offer a refund where the order was prepared correctly as you ordered it — for example a change of mind, or a sauce or extra you
          chose at checkout — or where food was not collected (see section 5).
        </p>
      </Section>

      <Section n={4} title="How refunds are paid">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-cream">Online card payments</strong> are refunded to the card you paid with, through our payment provider PayFast. We
            process the refund within 7 days of agreeing to it; your bank may then take a few more working days to show it in your account.
          </li>
          <li>
            <strong className="text-cream">Cash payments</strong> are refunded in cash at the shop or by bank transfer (EFT) to an account in your name.
          </li>
          <li>Refunds are for the amount paid for the affected items (plus any delivery fee if the whole order is cancelled by us).</li>
        </ul>
      </Section>

      <Section n={5} title="Orders that are not collected">
        <p>
          Please collect your order at the time shown on your order page. If an order has not been collected by closing time on the day it was ready,
          and we have not been able to reach you, it will be discarded because food cannot be safely kept or resold. Uncollected orders are not
          refunded.
        </p>
      </Section>

      <Section n={6} title="Your rights">
        <p>Nothing in this policy limits your rights under the Consumer Protection Act, 2008, or any other South African law.</p>
      </Section>

      <Section n={7} title="Contact us">
        <ContactBlock address={shop.address} />
        <p>
          See also our{" "}
          <Link href="/terms" className="text-gold hover:underline">
            Terms &amp; Conditions
          </Link>
          .
        </p>
      </Section>
    </PolicyPage>
  );
}
