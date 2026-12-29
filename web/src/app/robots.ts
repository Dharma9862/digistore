import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/marketplace',
          '/pricing',
          '/products/',
          '/store/',
          '/contact',
          '/support',
          '/legal/',
        ],
        disallow: ['/admin', '/seller', '/dashboard', '/cart', '/api/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
