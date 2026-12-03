import { MenuItemForm } from "@/components/admin/MenuItemForm";

export default async function AdminNewItemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <MenuItemForm base={`/${slug}`} />;
}
