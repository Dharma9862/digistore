import type { Metadata } from 'next';

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || 'https://digimarket.store';

export const SITE_NAME = 'DigiMarket';

export const DEFAULT_TITLE =
  'DigiMarket — AI-Powered Multi-Vendor Digital & Physical Marketplace';

export const DEFAULT_DESCRIPTION =
  'Discover, buy, and sell premium digital products, SaaS boilerplates, UI kits, eBooks, online courses, and subscription-backed physical goods on DigiMarket. Instant secure downloads, AI-powered seller tools, multi-currency checkout, and verified creator storefronts.';

export const DEFAULT_KEYWORDS = [
  'DigiMarket',
  'digital product marketplace',
  'multi-vendor marketplace',
  'buy digital products',
  'sell digital downloads',
  'SaaS boilerplates',
  'UI kits',
  'code templates',
  'eBooks and courses',
  'AI seller tools',
  'creator storefront',
  'instant digital delivery',
  'physical product subscriptions',
];

export function buildPageMetadata({
  title,
  description,
  path = '/',
  noIndex = false,
  keywords = [],
  imageUrl,
}: {
  title: string;
  description: string;
  path?: string;
  noIndex?: boolean;
  keywords?: string[];
  imageUrl?: string;
}): Metadata {
  const canonicalPath = path.startsWith('/') ? path : `/${path}`;
  const ogImages = imageUrl ? [{ url: imageUrl, alt: title }] : undefined;

  return {
    title,
    description,
    keywords: keywords.length ? [...DEFAULT_KEYWORDS, ...keywords] : DEFAULT_KEYWORDS,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      url: canonicalPath,
      siteName: SITE_NAME,
      title,
      description,
      ...(ogImages ? { images: ogImages } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
          googleBot: { index: false, follow: false },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
  };
}
