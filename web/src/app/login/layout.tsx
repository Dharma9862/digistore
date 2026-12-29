import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Sign In or Create an Account',
  description:
    'Sign in to DigiMarket with email, OTP, or Google OAuth to access your digital library, track orders, or manage your creator storefront.',
  path: '/login',
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
