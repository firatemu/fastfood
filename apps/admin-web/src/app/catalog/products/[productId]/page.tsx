import { redirect } from 'next/navigation';

type PageProps = { params: Promise<{ productId: string }> };

export default async function CatalogProductDetailRedirect({ params }: PageProps) {
  const { productId } = await params;
  redirect(`/catalog/products?focus=${encodeURIComponent(productId)}`);
}