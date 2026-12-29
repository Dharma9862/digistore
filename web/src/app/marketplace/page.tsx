'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Footer from '@/components/Footer';
import BuyerChatbot from '@/components/BuyerChatbot';
import { apiFetch, Product } from '@/lib/api';
import { useCurrency } from '@/lib/useCurrency';

interface Category {
  id: string;
  name: string;
  slug: string;
}

export default function MarketplaceHomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [productType, setProductType] = useState('');
  const [sort, setSort] = useState('newest');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [banners, setBanners] = useState<
    Array<{ id: string; title: string; imageUrl: string; linkUrl?: string | null }>
  >([]);
  const [recentlyViewed, setRecentlyViewed] = useState<
    Array<{ slug: string; title: string; price: string; thumbnailUrl: string }>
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {/* Search Header */}
        <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            DigiMarket Storefront
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse verified digital products, SaaS boilerplates, UI kits, and physical creator goods.
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SaaS kits, UI systems, Notion templates, eBooks..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              title="Voice Search"
              onClick={() => {
                const SpeechRec =
                  (
                    window as unknown as {
                      SpeechRecognition?: unknown;
                      webkitSpeechRecognition?: unknown;
                    }
                  ).SpeechRecognition ||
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
              className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-200 hover:border-indigo-500"
            >
              🎤 Voice Search
            </button>
          </div>
        </div>

        {/* Promotional Banners */}
        {banners.length > 0 && (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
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

        {/* Categories & Filters */}
        <div className="mt-8 flex flex-wrap gap-2">
          <button
            onClick={() => setSelectedCategory('')}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
              selectedCategory === ''
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-300'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.slug)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                selectedCategory === cat.slug
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-800 bg-slate-900 text-slate-300'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-3.5 text-xs">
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

        {/* Products Grid */}
        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
            <p className="text-slate-400">
              No matching products found. Try another category or keyword.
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
                    <span>{product.seller.storeName}</span>
                    <span>★ {Number(product.ratingAvg).toFixed(1)}</span>
                  </div>
                  <h3 className="mt-2 line-clamp-1 text-lg font-semibold text-white group-hover:text-indigo-300">
                    {product.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-slate-400">
                    {product.shortDescription}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
                    <span className="text-lg font-bold text-white">
                      {formatPrice(product.price)}
                    </span>
                    <span className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-indigo-300 group-hover:bg-indigo-600 group-hover:text-white">
                      View Details
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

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

      <Footer />
      <BuyerChatbot />
    </div>
  );
}
