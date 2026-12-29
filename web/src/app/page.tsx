'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Footer from '@/components/Footer';
import Testimonials from '@/components/Testimonials';
import BuyerChatbot from '@/components/BuyerChatbot';
import { apiFetch, Product } from '@/lib/api';
import { useCurrency } from '@/lib/useCurrency';

interface Category {
  id: string;
  name: string;
  slug: string;
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [productType, setProductType] = useState('');
  const [sort, setSort] = useState('newest');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [recentlyViewed, setRecentlyViewed] = useState<
    Array<{ slug: string; title: string; price: string; thumbnailUrl: string }>
  >([]);
  const [banners, setBanners] = useState<
    Array<{ id: string; title: string; imageUrl: string; linkUrl?: string | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const { formatPrice } = useCurrency();

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem('dm_recently_viewed');
        if (raw) setRecentlyViewed(JSON.parse(raw));
      } catch {}
    });
    apiFetch<{ categories: Category[] }>('/products/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
    apiFetch<{
      banners: Array<{ id: string; title: string; imageUrl: string; linkUrl?: string | null }>;
    }>('/integrations/banners')
      .then((res) => setBanners(res.banners))
      .catch(() => {});
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => setLoading(true));
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (search.trim()) params.set('q', search.trim());
    if (productType) params.set('type', productType);
    if (sort) params.set('sort', sort);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (minRating) params.set('minRating', minRating);

    apiFetch<{ products: Product[] }>(`/products?${params.toString()}`)
      .then((res) => setProducts(res.products))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [selectedCategory, search, productType, sort, maxPrice, minRating]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/60 via-slate-950 to-slate-950 py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Multi-Vendor Digital Marketplace • Instant Razorpay Checkout
          </span>

          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            Ship Faster with Curated{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              Digital Products
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base text-slate-400 sm:text-lg">
            Discover production-ready SaaS templates, Figma UI kits, eBooks, and creator tools—or
            launch your own creator store and earn commissions with automated license keys.
          </p>

          {/* Search & CTAs */}
          <div className="mx-auto mt-10 flex max-w-2xl flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SaaS kits, UI systems, Notion templates, eBooks..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              title="Voice Search"
              onClick={() => {
                const SpeechRec =
                  (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
                    .SpeechRecognition ||
                  (window as unknown as { webkitSpeechRecognition?: unknown })
                    .webkitSpeechRecognition;
                if (!SpeechRec) return;
                const rec = new (SpeechRec as new () => {
                  lang: string;
                  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
                  start: () => void;
                })();
                rec.lang = 'en-US';
                rec.onresult = (e) => {
                  const text = e.results[0]?.[0]?.transcript || '';
                  if (text) setSearch(text);
                };
                rec.start();
              }}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3.5 text-sm text-slate-200 hover:border-indigo-500"
            >
              🎤
            </button>
            <Link
              href="/marketplace"
              className="rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              Browse Store
            </Link>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-8 text-xs text-slate-400 sm:text-sm">
            <span>⚡ Instant Signed Downloads</span>
            <span>🔑 Auto-Generated License Keys</span>
            <span>💸 Creator Payouts via UPI &amp; Bank</span>
            <span>📱 Android App on Google Play</span>
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <main id="catalog" className="mx-auto w-full max-w-7xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        {banners.length > 0 && (
          <div className="mb-8 grid gap-4 sm:grid-cols-2">
            {banners.map((b) => (
              <a
                key={b.id}
                href={b.linkUrl || '#catalog'}
                className="group relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
              >
                <img
                  src={b.imageUrl}
                  alt={b.title}
                  className="h-36 w-full object-cover opacity-80 transition group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-end bg-gradient-to-t from-slate-950/90 to-transparent p-4">
                  <p className="text-sm font-bold text-white">{b.title}</p>
                </div>
              </a>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white">Explore Digital Assets</h2>
            <p className="mt-1 text-sm text-slate-400">
              Hand-crafted products from DigiMarket Originals and verified creators
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedCategory('')}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                selectedCategory === ''
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  selectedCategory === cat.slug
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Advanced Filters & Sorting */}
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-3.5 text-xs">
          <select
            value={productType}
            onChange={(e) => setProductType(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
          >
            <option value="">All Types</option>
            <option value="DIGITAL">Digital Only</option>
            <option value="PHYSICAL">Physical Only</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
          >
            <option value="newest">Sort: Featured &amp; Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="top_rated">Top Rated</option>
            <option value="popular">Most Popular</option>
          </select>
          <select
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
          >
            <option value="">Any Rating</option>
            <option value="4">4★ &amp; above</option>
            <option value="4.5">4.5★ &amp; above</option>
          </select>
          <input
            type="number"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹ Price"
            className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
          />
        </div>

        {loading ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
            <p className="text-slate-400">
              No matching digital products found. Try another category or keyword.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <Link
                key={product.id}
                href={`/products/${product.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 transition hover:-translate-y-1 hover:border-indigo-500/60"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-800">
                  <img
                    src={product.thumbnailUrl}
                    alt={product.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  {product.isFeatured && (
                    <span className="absolute left-3 top-3 rounded-full bg-indigo-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      Featured
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1.5">
                      {product.seller.storeName}
                      {product.seller.isPlatformOwner && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Official
                        </span>
                      )}
                    </span>
                    <span>★ {Number(product.ratingAvg).toFixed(1)}</span>
                  </div>

                  <h3 className="mt-2 line-clamp-1 text-lg font-semibold text-white group-hover:text-indigo-300">
                    {product.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-slate-400">
                    {product.shortDescription}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-white">
                        {formatPrice(product.price)}
                      </span>
                      {product.compareAtPrice && (
                        <span className="text-xs text-slate-500 line-through">
                          {formatPrice(product.compareAtPrice)}
                        </span>
                      )}
                    </div>
                    <span className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white">
                      View Details
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <Testimonials />

        {recentlyViewed.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-bold text-white">Recently Viewed</h2>
            <div className="mt-4 flex gap-4 overflow-x-auto pb-2">
              {recentlyViewed.map((rv) => (
                <Link
                  key={rv.slug}
                  href={`/products/${rv.slug}`}
                  className="w-56 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 p-3 transition hover:border-indigo-500"
                >
                  <img
                    src={rv.thumbnailUrl}
                    alt={rv.title}
                    className="h-28 w-full rounded-lg object-cover"
                  />
                  <p className="mt-2 line-clamp-1 text-xs font-semibold text-white">{rv.title}</p>
                  <p className="mt-0.5 text-xs font-bold text-indigo-400">₹{rv.price}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Creator CTA */}
      <section
        id="sell"
        className="border-t border-slate-800/80 bg-gradient-to-b from-slate-950 to-indigo-950/30 py-16"
      >
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
          <h2 className="text-3xl font-bold text-white">Turn Your Digital Work Into Income</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
            Register as a creator, upload your templates, eBooks, or UI kits, and receive instant
            Razorpay-backed sales. Request payouts directly to your UPI or Bank Account.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <Link
              href="/login?mode=register"
              className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
            >
              Create Creator Account
            </Link>
            <Link
              href="/seller"
              className="rounded-xl border border-slate-700 px-6 py-3 text-sm font-semibold text-white transition hover:border-indigo-400"
            >
              Go to Seller Studio
            </Link>
          </div>
        </div>
      </section>

      <Footer />
      <BuyerChatbot />
    </div>
  );
}
