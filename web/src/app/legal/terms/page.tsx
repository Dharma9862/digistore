import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Terms & Conditions',
  description:
    'Review DigiMarket terms of service, multi-vendor marketplace rules, licensing rights, and seller guidelines.',
  path: '/legal/terms',
});

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-white">Terms &amp; Conditions</h1>
        <p className="mt-2 text-xs text-slate-400">Last updated: December 29, 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="text-lg font-semibold text-white">1. Marketplace Overview</h2>
            <p className="mt-2">
              DigiMarket operates as a multi-vendor marketplace where both the platform owner and
              verified independent creators sell digital products (software templates, UI kits,
              eBooks, and creative assets).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">2. Licensing &amp; Usage</h2>
            <p className="mt-2">
              Each purchase grants a non-transferable license (Personal, Commercial, or Extended as
              specified on the product page). Redistribution, reselling, or sharing raw download
              links is strictly prohibited.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-white">3. Creator Responsibilities &amp; Payouts</h2>
            <p className="mt-2">
              Creators must only upload original or properly licensed digital goods. Platform
              commissions are deducted automatically per sale, and creators can request payouts from
              their available balance to verified UPI or bank accounts.
            </p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
