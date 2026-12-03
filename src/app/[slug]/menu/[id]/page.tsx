import { notFound } from "next/navigation";
import { MenuItemForm } from "@/components/admin/MenuItemForm";

export default async function AdminEditItemPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  return <MenuItemForm base={`/${slug}`} itemId={Number(id)} />;
}
