import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { BRAND } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${BRAND.name} — ${BRAND.tagline}`, template: `%s · ${BRAND.name}` },
  description: `Order kotas, hotdogs and chips from ${BRAND.name}, ${BRAND.addressShort}. Pay online or cash on collection.`,
  applicationName: BRAND.name,
};

export const viewport: Viewport = {
  themeColor: "#101214",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Everything here is live data rendered per request (menu, stock, order status), so opt the
  // whole tree out of prerendering — including the 404 page, which would otherwise try to
  // write to the read-only static-assets cache on Workers.
  await connection();
  return (
    <html lang="en-ZA">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
