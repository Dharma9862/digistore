import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Digital & Physical Delivery Policy',
  description:
    'Learn how instant digital downloads, license keys, and subscription-backed physical deliveries work on DigiMarket.',
  path: '/legal/shipping-delivery',
});

export default function ShippingDeliveryPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-white">Digital Delivery Policy</h1>
        <p className="mt-2 text-xs text-slate-400">Last updated: December 29, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="text-lg font-semibold text-white">1. Instant Electronic Delivery</h2>
            <p className="mt-2">
              DigiMarket sells 100% digital products. No physical items are shipped. Immediately
              after successful Razorpay payment verification, your purchased files and license keys
              become available in your <strong>Dashboard → My Library</strong> (on web and Android).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">2. Download Limits &amp; Support</h2>
            <p className="mt-2">
              Each order item includes secure signed download links. If you experience any trouble
              downloading your purchase, email{' '}
              <span className="text-indigo-400">
                {process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@digimarket.store'}
              </span>{' '}
              with your order ID.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
