import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Marketplace — Browse Digital & Physical Products',
  description:
    'Explore verified UI kits, SaaS boilerplates, eBooks, online courses, software templates, and subscription-backed physical products on DigiMarket.',
  path: '/marketplace',
  keywords: ['browse digital products', 'buy templates', 'creator marketplace'],
});

export default function MarketplaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
