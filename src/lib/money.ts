/** Formats integer cents as South African Rand, e.g. 2850 -> "R28.50", 2800 -> "R28". */
export function formatZAR(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const rands = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = rem === 0 ? `R${rands}` : `R${rands}.${String(rem).padStart(2, "0")}`;
  return negative ? `-${body}` : body;
}

/** Parses a rand amount typed by a person ("28", "28.5", "R28,50") into cents. Returns null if invalid. */
export function randsToCents(input: string | number): number | null {
  const raw = typeof input === "number" ? String(input) : input.trim().replace(/^R\s*/i, "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export function centsToRandsInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
