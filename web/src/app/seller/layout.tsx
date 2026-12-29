import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Seller Studio & Storefront Management',
  description: 'Manage products, AI-generated listings, orders, analytics, coupons, and payouts on DigiMarket.',
  path: '/seller',
  noIndex: true,
});

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
