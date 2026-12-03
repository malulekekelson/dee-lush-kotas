"use client";

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
  onLabel = "In stock",
  offLabel = "Out of order",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  onLabel?: string;
  offLabel?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex shrink-0 items-center gap-2 disabled:opacity-50"
    >
      <span className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-ok/80" : "bg-bad/70"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </span>
      <span className={`w-24 text-left text-xs font-semibold ${checked ? "text-ok" : "text-bad"}`}>{checked ? onLabel : offLabel}</span>
    </button>
  );
}
