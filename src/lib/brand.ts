export const BRAND = {
  name: "Dee-Lush Kota's",
  tagline: "Cravings Made Delicious",
  phones: [
    { display: "063 539 9448", tel: "+27635399448" },
    { display: "068 308 9600", tel: "+27683089600" },
  ],
  /** WhatsApp number in international format, digits only (063 539 9448 -> 27635399448). */
  whatsapp: { display: "063 539 9448", number: "27635399448" },
  /** Forwarded by Cloudflare Email Routing to the owner's inbox. */
  email: "info@deelush.co.za",
  timeZone: "Africa/Johannesburg",
} as const;

// The shop address is a setting (admin → Shop) so it can change without a code release.

/** Google Maps search link for an address. */
export function mapsUrlFor(address: string): string {
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${address}, South Africa`);
}

