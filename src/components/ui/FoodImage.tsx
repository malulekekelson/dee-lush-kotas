/* eslint-disable @next/next/no-img-element */

/** Menu photo from R2, or a branded illustration when no photo has been uploaded yet. */
export function FoodImage({ src, alt, categoryId, className = "" }: { src: string | null; alt: string; categoryId: string; className?: string }) {
  if (src) {
    return <img src={src} alt={alt} loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-coal-2 to-ink ${className}`} aria-hidden>
      {categoryId === "chips" ? <ChipsArt /> : categoryId === "hotdogs" ? <HotdogArt /> : <KotaArt />}
    </div>
  );
}

function KotaArt() {
  return (
    <svg viewBox="0 0 120 90" className="h-3/4 w-3/4 max-h-28">
      <path d="M18 38c0-12 14-20 42-20s42 8 42 20v6H18z" fill="#d6a740" />
      <rect x="18" y="44" width="84" height="36" rx="8" fill="#ecd08a" />
      <path d="M28 44h64v12c0 6-4 10-10 10H38c-6 0-10-4-10-10z" fill="#a97d22" />
      <circle cx="44" cy="50" r="5" fill="#f87171" />
      <circle cx="76" cy="52" r="5" fill="#f87171" />
      <path d="M34 47h8M52 47h6M64 49h8M84 47h4" stroke="#f6efe0" strokeWidth="3" strokeLinecap="round" />
      <path d="M30 42c8 4 14-3 22 1s14-3 22 1 14-3 18 0" stroke="#4ade80" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function HotdogArt() {
  return (
    <svg viewBox="0 0 120 90" className="h-3/4 w-3/4 max-h-28">
      <rect x="12" y="42" width="96" height="26" rx="13" fill="#ecd08a" />
      <rect x="18" y="36" width="84" height="16" rx="8" fill="#c2410c" />
      <path d="M24 44c6-6 12 6 18 0s12 6 18 0 12 6 18 0 12 6 18 0" stroke="#fbbf24" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="12" y="54" width="96" height="14" rx="7" fill="#d6a740" />
    </svg>
  );
}

function ChipsArt() {
  return (
    <svg viewBox="0 0 120 90" className="h-3/4 w-3/4 max-h-28">
      {[30, 40, 50, 60, 70, 80, 90].map((x, i) => (
        <rect key={x} x={x - 3} y={14 + (i % 3) * 6} width="7" height="44" rx="2" fill="#ecd08a" transform={`rotate(${(i - 3) * 5} ${x} 60)`} />
      ))}
      <path d="M26 46h68l-8 34H34z" fill="#a97d22" />
      <path d="M26 46h68l-2 8H28z" fill="#d6a740" />
    </svg>
  );
}
