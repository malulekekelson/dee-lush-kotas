import type { ShopStatus } from "@/lib/types";

const STYLES: Record<ShopStatus["state"], { dot: string; ring: string }> = {
  open: { dot: "bg-ok", ring: "border-ok/40 bg-ok/10 text-ok" },
  busy: { dot: "bg-warn", ring: "border-warn/40 bg-warn/10 text-warn" },
  closed: { dot: "bg-bad", ring: "border-bad/40 bg-bad/10 text-bad" },
};

export function StatusBadge({ status }: { status: ShopStatus }) {
  const s = STYLES[status.state];
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold ${s.ring}`}>
      <span className={`relative flex h-2.5 w-2.5`}>
        {status.state !== "closed" && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${s.dot}`} />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${s.dot}`} />
      </span>
      {status.headline}
    </span>
  );
}
