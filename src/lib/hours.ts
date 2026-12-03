import type { OperatingHours, ShopSettings, ShopStatus } from "./types";

// South Africa Standard Time is UTC+2 all year (no daylight saving), so a fixed
// offset is exact for Africa/Johannesburg and avoids depending on runtime tz data.
const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export interface SastClock {
  dayOfWeek: number;
  minutes: number; // minutes since local midnight
  date: string; // YYYY-MM-DD in SAST
}

export function sastClock(now: Date = new Date()): SastClock {
  const local = new Date(now.getTime() + SAST_OFFSET_MS);
  return {
    dayOfWeek: local.getUTCDay(),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    date: local.toISOString().slice(0, 10),
  };
}

/** UTC ISO bounds [start, end) for a SAST calendar day (YYYY-MM-DD). */
export function sastDayBounds(date: string): { start: string; end: string } {
  const startMs = Date.parse(`${date}T00:00:00.000Z`) - SAST_OFFSET_MS;
  return {
    start: new Date(startMs).toISOString(),
    end: new Date(startMs + 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function formatHoursRange(h: OperatingHours | undefined): string {
  if (!h || h.isClosed) return "Closed";
  return `${h.openTime} – ${h.closeTime}`;
}

/** Groups consecutive days with identical hours: "Monday – Friday: 12:00 – 18:00". */
export function groupHours(hours: OperatingHours[]): { label: string; hours: string }[] {
  // Display order Monday..Sunday
  const order = [1, 2, 3, 4, 5, 6, 0];
  const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]));
  const groups: { start: number; end: number; hours: string }[] = [];
  for (const d of order) {
    const label = formatHoursRange(byDay.get(d));
    const last = groups[groups.length - 1];
    if (last && last.hours === label) last.end = d;
    else groups.push({ start: d, end: d, hours: label });
  }
  return groups.map((g) => ({
    label: g.start === g.end ? DAY_NAMES[g.start] : `${DAY_NAMES[g.start]} – ${DAY_NAMES[g.end]}`,
    hours: g.hours,
  }));
}

function nextOpening(hours: OperatingHours[], clock: SastClock): string | null {
  const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]));
  for (let offset = 0; offset < 8; offset++) {
    const day = (clock.dayOfWeek + offset) % 7;
    const h = byDay.get(day);
    if (!h || h.isClosed) continue;
    if (offset === 0 && clock.minutes >= toMinutes(h.openTime)) continue;
    const when = offset === 0 ? "today" : offset === 1 ? "tomorrow" : DAY_NAMES[day];
    return `${when} at ${h.openTime}`;
  }
  return null;
}

export function computeShopStatus(hours: OperatingHours[], settings: ShopSettings, now: Date = new Date()): ShopStatus {
  const clock = sastClock(now);
  const today = hours.find((h) => h.dayOfWeek === clock.dayOfWeek);
  const isWithinHours =
    !!today && !today.isClosed && clock.minutes >= toMinutes(today.openTime) && clock.minutes < toMinutes(today.closeTime);
  const todayHours = formatHoursRange(today);
  const next = nextOpening(hours, clock);

  switch (settings.overrideMode) {
    case "closed":
      return {
        state: "closed",
        orderMode: "unavailable",
        headline: "Closed",
        detail: "We're not taking orders right now. Please check back soon.",
        isWithinHours,
        todayHours,
      };
    case "busy":
      return {
        state: "busy",
        orderMode: "now",
        headline: "Open · Busy",
        detail: settings.busyMessage || "We're very busy right now — expect a longer wait.",
        isWithinHours,
        todayHours,
      };
    case "open":
      return {
        state: "open",
        orderMode: "now",
        headline: "Open now",
        detail: "Orders go straight to the kitchen.",
        isWithinHours,
        todayHours,
      };
    case "auto":
    default:
      if (isWithinHours) {
        return {
          state: "open",
          orderMode: "now",
          headline: "Open now",
          detail: `Open until ${today!.closeTime} today.`,
          isWithinHours,
          todayHours,
        };
      }
      return {
        state: "closed",
        orderMode: settings.acceptPreorders ? "preorder" : "unavailable",
        headline: "Closed",
        detail: settings.acceptPreorders
          ? `Pre-orders welcome — we'll prepare yours when we open${next ? ` ${next}` : ""}.`
          : `We open again${next ? ` ${next}` : " soon"}.`,
        isWithinHours,
        todayHours,
      };
  }
}
