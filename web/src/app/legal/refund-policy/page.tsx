import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Refund & Cancellation Policy',
  description:
    'Understand DigiMarket refund eligibility, cancellation rules, and digital product dispute resolution.',
  path: '/legal/refund-policy',
});

export default function RefundPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-white">Refund &amp; Cancellation Policy</h1>
        <p className="mt-2 text-xs text-slate-400">Last updated: December 29, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="text-lg font-semibold text-white">1. Digital Goods Policy</h2>
            <p className="mt-2">
              Because all products on DigiMarket are intangible, downloadable digital goods with
              instant access and license keys, all sales are generally final once a file has been
              downloaded.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">2. Eligible Refund Cases</h2>
            <p className="mt-2">
              You are eligible for a full refund within 7 days of purchase if: (a) the file is
              corrupted or unusable and the creator cannot fix it within 48 hours, (b) the product
              is materially different from its description, or (c) a duplicate payment occurred.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">3. Processing Time</h2>
            <p className="mt-2">
              Approved refunds are processed back to the original Razorpay payment method within 5–7
              business days. Contact{' '}
              <span className="text-indigo-400">
                {process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@digimarket.store'}
              </span>{' '}
              with your Order Number to request assistance.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
