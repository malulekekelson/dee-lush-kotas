import { MenuList } from "@/components/admin/MenuList";

export default async function AdminMenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <MenuList base={`/${slug}`} />;
}
