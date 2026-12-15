import Link from "next/link";
import { WhatsAppIcon, whatsappUrl } from "@/components/ui/WhatsApp";
import { BRAND } from "@/lib/brand";

export const POLICIES_UPDATED = "15 December 2026";

/** Shared layout for the Terms and Refund pages: readable prose on the brand background. */
export function PolicyPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/" className="text-sm text-gold hover:underline">
        ← Back to the menu
      </Link>
      <h1 className="heading mt-4 text-3xl text-gold sm:text-4xl">{title}</h1>
      <p className="mt-1 text-sm text-muted">Last updated: {POLICIES_UPDATED}</p>
      <p className="mt-4 text-cream/90">{intro}</p>
      <div className="mt-8 space-y-8">{children}</div>
      <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-coal-3 pt-6 text-sm">
        <Link href="/terms" className="text-gold hover:underline">
          Terms &amp; Conditions
        </Link>
        <Link href="/refunds" className="text-gold hover:underline">
          Refund &amp; Cancellation Policy
        </Link>
        <Link href="/track" className="text-gold hover:underline">
          Track an order
        </Link>
      </nav>
    </main>
  );
}

export function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-cream">
        <span className="text-gold">{n}.</span> {title}
      </h2>
      <div className="mt-2 space-y-3 leading-relaxed text-cream/85">{children}</div>
    </section>
  );
}

/** How to reach the shop, with the current address from settings. */
export function ContactBlock({ address }: { address: string }) {
  return (
    <ul className="space-y-1">
      <li>
        <strong className="text-cream">{BRAND.name}</strong>, {address}
      </li>
      <li>
        Phone:{" "}
        {BRAND.phones.map((p, i) => (
          <span key={p.tel}>
            {i > 0 && " / "}
            <a className="text-gold hover:underline" href={`tel:${p.tel}`}>
              {p.display}
            </a>
          </span>
        ))}
      </li>
      <li>
        Email:{" "}
        <a className="text-gold hover:underline" href={`mailto:${BRAND.email}`}>
          {BRAND.email}
        </a>
      </li>
      <li>
        <a className="inline-flex items-center gap-1.5 text-[#4ade80] hover:underline" href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon className="h-4 w-4" /> WhatsApp {BRAND.whatsapp.display}
        </a>
      </li>
    </ul>
  );
}
