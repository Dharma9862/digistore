import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

interface SitemapProduct {
  slug: string;
  updatedAt?: string;
  seller?: { slug?: string };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/marketplace`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${SITE_URL}/pricing`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/support`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/legal/privacy-policy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/legal/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/legal/refund-policy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/legal/shipping-delivery`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
  try {
    const res = await fetch(`${apiBase}/products?limit=100`, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return staticRoutes;

    const data = (await res.json()) as { products?: SitemapProduct[] };
    const products = data.products || [];

    const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
      url: `${SITE_URL}/products/${p.slug}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

    const seenStores = new Set<string>();
    const storeEntries: MetadataRoute.Sitemap = [];
    for (const p of products) {
      const storeSlug = p.seller?.slug;
      if (storeSlug && !seenStores.has(storeSlug)) {
        seenStores.add(storeSlug);
        storeEntries.push({
          url: `${SITE_URL}/store/${storeSlug}`,
          lastModified: now,
          changeFrequency: 'weekly',
          priority: 0.7,
        });
      }
    }

    return [...staticRoutes, ...productEntries, ...storeEntries];
  } catch {
    return staticRoutes;
  }
}
