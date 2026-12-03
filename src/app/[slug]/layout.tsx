import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { AdminNav } from "@/components/admin/AdminNav";
import { getEnv } from "@/db/client";
import { isAdminSession, isAdminSlug } from "@/lib/server/auth";

// Hidden admin portal. The path segment is a secret (ADMIN_PATH_SLUG); every other value of
// [slug] is a plain 404, and nothing in the customer UI, robots.txt or sitemap links here.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Kitchen", robots: { index: false, follow: false, nocache: true } };

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const env = await getEnv();
  if (!isAdminSlug(env, slug)) notFound();

  if (!(await isAdminSession())) return <AdminLogin slug={slug} />;

  return (
    <div className="min-h-dvh">
      <AdminNav base={`/${slug}`} />
      <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
    </div>
  );
}
