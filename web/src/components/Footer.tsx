'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

function FooterLinks() {
  const pathname = usePathname();

  const footerLinkClass = (href: string) =>
    `rounded-lg px-2.5 py-1 transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-500/15 hover:text-white active:scale-95 active:ring-2 active:ring-indigo-400/50 ${
      pathname === href
        ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
        : 'text-slate-400'
    }`;

  return (
    <div className="flex flex-wrap gap-x-2 gap-y-2 text-xs font-medium">
      <Link href="/pricing" className={footerLinkClass('/pricing')}>
        Pricing
      </Link>
      <Link href="/legal/privacy-policy" className={footerLinkClass('/legal/privacy-policy')}>
        Privacy Policy
      </Link>
      <Link href="/legal/terms" className={footerLinkClass('/legal/terms')}>
        Terms &amp; Conditions
      </Link>
      <Link href="/legal/refund-policy" className={footerLinkClass('/legal/refund-policy')}>
        Refund Policy
      </Link>
      <Link
        href="/legal/shipping-delivery"
        className={footerLinkClass('/legal/shipping-delivery')}
      >
        Digital Delivery
      </Link>
      <Link href="/contact" className={footerLinkClass('/contact')}>
        Contact Us
      </Link>
    </div>
  );
}

export default function Footer() {

  return (
    <footer className="border-t border-slate-800/80 bg-slate-950 py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div>
            <p className="text-base font-bold text-white">
              Digi<span className="text-indigo-400">Market</span>
            </p>
            <p className="mt-1.5 max-w-sm text-xs text-slate-400">
              Multi-vendor digital product marketplace for templates, UI kits, code, eBooks, and
              creator tools with instant secure downloads.
            </p>
          </div>

          <Suspense fallback={<div className="h-6 w-64" />}>
            <FooterLinks />
          </Suspense>

          <a
            href={
              process.env.NEXT_PUBLIC_PLAY_STORE_URL ||
              'https://play.google.com/store/apps/details?id=com.digimarket.digimarket_app'
            }
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-slate-800/90 hover:shadow-lg hover:shadow-indigo-950/50 active:scale-95 active:ring-2 active:ring-indigo-400/60"
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M3.6 2.3c-.4.4-.6 1-.6 1.7v16c0 .7.2 1.3.6 1.7l.1.1 9-9v-.2l-9-9-.1-.3z"
              />
              <path
                fill="#34A853"
                d="M15.7 15.1l-3-3v-.2l3-3 .1.1 3.5 2c1 .6 1 1.5 0 2.1l-3.5 2-.1 0z"
              />
              <path
                fill="#FBBC05"
                d="M15.8 15l-3.1-3.1-9 9c.3.4.9.4 1.6.1l10.5-6z"
              />
              <path
                fill="#EA4335"
                d="M15.8 8.9L5.3 2.9c-.7-.4-1.3-.3-1.6.1l9 9 3.1-3.1z"
              />
            </svg>
            <div className="text-left leading-tight">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Get it on
              </span>
              <span className="block text-sm font-semibold text-white">Google Play</span>
            </div>
          </a>
        </div>

        <div className="mt-8 border-t border-slate-900 pt-6 text-center text-xs text-slate-500">
          © 2026 DigiMarket. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
