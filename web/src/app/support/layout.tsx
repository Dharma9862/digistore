import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Customer Support & Help Center',
  description:
    'Get help with DigiMarket orders, digital product downloads, license keys, refunds, and seller payouts via support tickets and live assistance.',
  path: '/support',
  keywords: ['customer support', 'help center', 'order support'],
});

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
