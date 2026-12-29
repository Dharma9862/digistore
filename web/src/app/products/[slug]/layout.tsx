import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

interface ProductMetaResponse {
  product?: {
    title?: string;
    shortDesc?: string;
    description?: string;
    thumbnailUrl?: string;
    category?: { name?: string };
    seller?: { storeName?: string };
  };
}

function humanizeSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const fallbackTitle = humanizeSlug(slug) || 'Product Details';
  const fallbackDesc = `View details, pricing, previews, reviews, and instant download options for ${fallbackTitle} on DigiMarket.`;

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
  try {
    const res = await fetch(`${apiBase}/products/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(2000),
      next: { revalidate: 300 },
    });
    if (!res.ok) {
      return buildPageMetadata({
        title: fallbackTitle,
        description: fallbackDesc,
        path: `/products/${slug}`,
      });
    }
    const data = (await res.json()) as ProductMetaResponse;
    const product = data.product;
    if (!product?.title) {
      return buildPageMetadata({
        title: fallbackTitle,
        description: fallbackDesc,
        path: `/products/${slug}`,
      });
    }

    const rawDesc = product.shortDesc || product.description || fallbackDesc;
    const description = rawDesc.replace(/\s+/g, ' ').trim().slice(0, 160);
    const keywords = [
      product.title,
      product.category?.name,
      product.seller?.storeName,
    ].filter((v): v is string => Boolean(v));

    return buildPageMetadata({
      title: product.title,
      description,
      path: `/products/${slug}`,
      keywords,
      imageUrl: product.thumbnailUrl || undefined,
    });
  } catch {
    return buildPageMetadata({
      title: fallbackTitle,
      description: fallbackDesc,
      path: `/products/${slug}`,
    });
  }
}

export default function ProductSlugLayout({ children }: { children: React.ReactNode }) {
  return children;
}
