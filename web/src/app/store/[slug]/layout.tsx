import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

interface StoreMetaResponse {
  seller?: {
    storeName?: string;
    bio?: string | null;
    bannerUrl?: string | null;
    logoUrl?: string | null;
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
  const fallbackName = humanizeSlug(slug) || 'Creator Storefront';
  const fallbackDesc = `Browse digital and physical products from ${fallbackName} on DigiMarket.`;

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
  try {
    const res = await fetch(`${apiBase}/products/store/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(2000),
      next: { revalidate: 300 },
    });
    if (!res.ok) {
      return buildPageMetadata({
        title: `${fallbackName} — Creator Storefront`,
        description: fallbackDesc,
        path: `/store/${slug}`,
      });
    }
    const data = (await res.json()) as StoreMetaResponse;
    const seller = data.seller;
    if (!seller?.storeName) {
      return buildPageMetadata({
        title: `${fallbackName} — Creator Storefront`,
        description: fallbackDesc,
        path: `/store/${slug}`,
      });
    }

    const description = (seller.bio || fallbackDesc).replace(/\s+/g, ' ').trim().slice(0, 160);
    return buildPageMetadata({
      title: `${seller.storeName} — Creator Storefront`,
      description,
      path: `/store/${slug}`,
      keywords: [seller.storeName, 'creator storefront', 'verified seller'],
      imageUrl: seller.bannerUrl || seller.logoUrl || undefined,
    });
  } catch {
    return buildPageMetadata({
      title: `${fallbackName} — Creator Storefront`,
      description: fallbackDesc,
      path: `/store/${slug}`,
    });
  }
}

export default function StoreSlugLayout({ children }: { children: React.ReactNode }) {
  return children;
}
