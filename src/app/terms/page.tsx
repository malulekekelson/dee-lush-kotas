import type { Metadata } from "next";
import Link from "next/link";
import { ContactBlock, PolicyPage, Section } from "@/components/storefront/PolicyPage";
import { getDb } from "@/db/client";
import { loadShopInfo } from "@/db/settings";
import { BRAND } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Terms & Conditions · ${BRAND.name}` };

export default async function TermsPage() {
  const shop = await loadShopInfo(await getDb());
  const site = "deelush.co.za";
  return (
    <PolicyPage
      title="Terms & Conditions"
      intro={`These terms apply when you order food from ${BRAND.name} through ${site}. By placing an order you agree to them, so please read them together with our Refund & Cancellation Policy.`}
    >
      <Section n={1} title="Who we are">
        <p>
          {site} is run by {BRAND.name}, a takeaway food business in South Africa. You can reach us using the details in section 12.
        </p>
      </Section>

      <Section n={2} title="Placing an order">
        <ul className="list-disc space-y-1 pl-5">
          <li>When you place an order you will get an order code (for example DLK-7KQ2MX) and an order page where you can follow its progress.</li>
          <li>
            Your order is accepted once it shows “Received”. For online payments, this happens only after the payment has been successfully completed.
          </li>
          <li>
            We may decline or cancel an order — for example if an item is no longer available, we are closed or too busy, or we cannot deliver to your
            address. If this happens you will not be charged, or you will be refunded in full.
          </li>
          <li>Pre-orders placed outside our opening hours are prepared once we open.</li>
          <li>Please give a correct name and phone number so we can contact you about your order.</li>
        </ul>
      </Section>

      <Section n={3} title="Prices">
        <p>
          All prices are in South African Rand (ZAR). The total you pay is shown at checkout before you place your order, including any delivery fee.
          Prices and menu items may change from time to time, but the price shown when you place your order is the price you pay.
        </p>
      </Section>

      <Section n={4} title="Payment">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-cream">Cash in person:</strong> pay when you collect your order, or pay the driver on delivery. Please have the
            correct amount if you can, or tell us at checkout what note you will pay with.
          </li>
          <li>
            <strong className="text-cream">Online payments</strong> (when available) are processed securely by our payment provider, PayFast. We never see
            or store your full card details.
          </li>
        </ul>
      </Section>

      <Section n={5} title="Collection and delivery">
        <ul className="list-disc space-y-1 pl-5">
          <li>Collection orders are collected from {shop.address}.</li>
          <li>
            Delivery is offered only where shown at checkout{shop.deliveryArea ? ` (currently ${shop.deliveryArea})` : ""}. Please give a complete
            address and keep your phone nearby.
          </li>
          <li>Preparation and delivery times are estimates and may be longer when we are busy.</li>
          <li>Orders that are not collected are handled as set out in our Refund &amp; Cancellation Policy.</li>
        </ul>
      </Section>

      <Section n={6} title="Allergies and dietary needs">
        <p>
          Our food is prepared in one kitchen and may contain or come into contact with common allergens such as wheat (gluten), milk, eggs, soya and
          mustard. If you have an allergy, please contact us before ordering. We cannot guarantee that any item is free from allergens.
        </p>
        <p>If you remove an ingredient or add a note, we will do our best to follow it, but notes are requests and not guarantees.</p>
      </Section>

      <Section n={7} title="Cancellations and refunds">
        <p>
          See our{" "}
          <Link href="/refunds" className="text-gold hover:underline">
            Refund &amp; Cancellation Policy
          </Link>{" "}
          for when you can cancel, what to do if something is wrong with your order, and how refunds are paid.
        </p>
      </Section>

      <Section n={8} title="Your personal information">
        <p>
          We collect only what we need to prepare and hand over your order: your name, phone number, delivery address (for deliveries) and email
          address (for online payment receipts). We use it to process your order, contact you about it, and keep our sales records.
        </p>
        <p>
          We do not sell your information or use it for marketing without your permission. It is shared only with service providers who help us run
          the site and take payments (such as our hosting provider and PayFast), and only as needed. You may ask us what information we hold about you,
          or ask us to correct or delete it, using the contact details below. We handle your information in line with the Protection of Personal
          Information Act, 2013 (POPIA).
        </p>
      </Section>

      <Section n={9} title="Using this website">
        <p>
          Please use the site only to place genuine orders. Don&apos;t misuse it, try to interfere with how it works, or place orders in someone else&apos;s
          name without their permission. We may refuse orders that appear to be fake or abusive.
        </p>
      </Section>

      <Section n={10} title="Our responsibility">
        <p>
          We take care to make good, safe food and to run the site properly. As far as the law allows, our responsibility for any order is limited to
          the amount you paid for it. Nothing in these terms limits any right you have under the Consumer Protection Act, 2008, or other South African
          law.
        </p>
      </Section>

      <Section n={11} title="Changes to these terms">
        <p>
          We may update these terms from time to time. The version on this page when you place your order applies to that order. These terms are
          governed by the laws of South Africa.
        </p>
      </Section>

      <Section n={12} title="Contact us">
        <ContactBlock address={shop.address} />
      </Section>
    </PolicyPage>
  );
}
