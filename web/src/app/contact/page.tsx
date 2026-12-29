import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Contact & Support',
  description:
    'Contact DigiMarket for order assistance, creator payout inquiries, licensing questions, or business partnerships.',
  path: '/contact',
});

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-white">Contact &amp; Support</h1>
        <p className="mt-2 text-sm text-slate-400">
          Need help with an order, creator payout, or licensing? Reach out to our team.
        </p>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-indigo-400">
              Email Support
            </h2>
            <p className="mt-2 text-base font-medium text-white">
              {process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@digimarket.store'}
            </p>
            <p className="mt-1 text-xs text-slate-400">Response time: within 24 business hours</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-indigo-400">
              Platform Hours
            </h2>
            <p className="mt-2 text-base font-medium text-white">Mon – Sat, 10:00 AM – 6:00 PM IST</p>
            <p className="mt-1 text-xs text-slate-400">
              Instant digital downloads are available 24/7.
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
