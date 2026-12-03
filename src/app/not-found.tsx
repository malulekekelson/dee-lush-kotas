import Link from "next/link";
import { BRAND } from "@/lib/brand";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 text-center">
      <p className="heading text-6xl text-gold">404</p>
      <p className="mt-3 text-muted">That page isn&apos;t on the menu.</p>
      <Link href="/" className="btn-gold mt-6">
        Back to {BRAND.name}
      </Link>
    </main>
  );
}
