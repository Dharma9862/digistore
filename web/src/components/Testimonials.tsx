'use client';

const TESTIMONIALS = [
  {
    name: 'Rohan Mehta',
    role: 'Indie SaaS Founder',
    quote:
      'Purchased a Next.js starter kit and launched my MVP in 4 days. Instant download and license key worked right away.',
    rating: 5,
  },
  {
    name: 'Ananya Verma',
    role: 'UI/UX Creator',
    quote:
      'Uploading my Figma UI kits takes minutes, and the AI Copywriter saves me hours. Razorpay payouts to my UPI are super smooth.',
    rating: 5,
  },
  {
    name: 'Karthik Nair',
    role: 'Full-Stack Developer',
    quote:
      'Both the web store and Android app sync my library seamlessly. Clean licensing and reliable updates from verified sellers.',
    rating: 5,
  },
  {
    name: 'Priya Deshmukh',
    role: 'Digital Illustrator',
    quote:
      'I started with digital brush packs and later unlocked the physical merch subscription. Everything is managed from one seller panel.',
    rating: 5,
  },
  {
    name: 'Siddharth Rao',
    role: 'Notion Template Maker',
    quote:
      'My buyers love the instant signed download links and PDF invoices. My monthly recurring creator earnings doubled in two months.',
    rating: 5,
  },
  {
    name: 'Meera Krishnan',
    role: 'Mobile App Developer',
    quote:
      'Clean UI, fast Razorpay checkout, and zero friction when downloading source code bundles on desktop or Android.',
    rating: 5,
  },
  {
    name: 'Arjun Kapoor',
    role: 'Audio Producer',
    quote:
      'Selling royalty-free sound packs here is effortless. Payout requests are transparent and settled quickly.',
    rating: 5,
  },
];

export default function Testimonials() {
  const loopItems = [...TESTIMONIALS, ...TESTIMONIALS];

  return (
    <section className="mt-12 overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-900/40 p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Trusted by Buyers &amp; Creators</h2>
          <p className="mt-1 text-xs text-slate-400">
            Verified feedback from our marketplace community (hover to pause)
          </p>
        </div>

        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          4.9 / 5 Average Rating
        </span>
      </div>

      <div className="relative mt-6 overflow-hidden">
        <div className="animate-dm-marquee gap-5">
          {loopItems.map((t, idx) => (
            <div
              key={`${t.name}-${idx}`}
              className="flex w-80 shrink-0 flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/75 p-5 sm:w-[340px]"
            >
              <div>
                <p className="text-xs tracking-wider text-amber-400">{'★'.repeat(t.rating)}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  &ldquo;{t.quote}&rdquo;
                </p>
              </div>
              <div className="mt-5 border-t border-slate-800/80 pt-3">
                <p className="text-sm font-semibold text-white">{t.name}</p>
                <p className="text-xs text-slate-400">{t.role}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
