export const BRAND = {
  name: "Dee-Lush Kota's",
  tagline: "Cravings Made Delicious",
  address: "6812 Molware Estate, Centurion, South Africa",
  addressShort: "6812 Molware Estate, Centurion",
  phones: [
    { display: "063 539 9448", tel: "+27635399448" },
    { display: "068 308 9600", tel: "+27683089600" },
  ],
  /** WhatsApp number in international format, digits only (063 539 9448 -> 27635399448). */
  whatsapp: { display: "063 539 9448", number: "27635399448" },
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Molware Estate, Centurion, South Africa"),
  timeZone: "Africa/Johannesburg",
} as const;
