import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Seller & Buyer Pricing Plans',
  description:
    'Compare DigiMarket membership and seller subscription plans starting from ₹499, ₹699, and ₹999. Unlock physical product selling, lower platform commissions, and AI seller tools.',
  path: '/pricing',
  keywords: ['seller plans', 'marketplace pricing', 'physical product subscription'],
});

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
