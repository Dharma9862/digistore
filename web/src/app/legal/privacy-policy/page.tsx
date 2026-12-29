import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Privacy Policy',
  description:
    'Read how DigiMarket collects, protects, and processes account, payment, and digital delivery data across web and mobile.',
  path: '/legal/privacy-policy',
});

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
        <p className="mt-2 text-xs text-slate-400">Last updated: December 29, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="text-lg font-semibold text-white">1. Information We Collect</h2>
            <p className="mt-2">
              DigiMarket collects account details (name, email address, encrypted password), seller
              payout details (UPI ID or bank account details for creators), and transaction records
              required to deliver digital products and license keys across our web and Android
              applications.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">2. Payment Processing (Razorpay)</h2>
            <p className="mt-2">
              All payments are processed securely via Razorpay. DigiMarket does not store your
              credit/debit card numbers, CVV, or UPI PINs on our servers. Razorpay&apos;s privacy
              policy governs payment data handled during checkout.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">3. How We Use Your Data</h2>
            <p className="mt-2">
              We use your information to authenticate your account, generate signed download links,
              issue license keys, process creator payouts, prevent fraud, and send essential order
              or account notifications.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">4. Data Deletion &amp; Contact</h2>
            <p className="mt-2">
              You may request account or data deletion at any time by contacting{' '}
              <span className="text-indigo-400">
                {process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@digimarket.store'}
              </span>
              .
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
