'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Footer from '@/components/Footer';
import { apiFetch, getToken, Product } from '@/lib/api';

interface StoreData {
  id: string;
  storeName: string;
  slug: string;
  bio?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  isPlatformOwner: boolean;
  isVerified: boolean;
  products: Product[];
}

export default function SellerStorefrontPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <StorefrontContent />
    </Suspense>
  );
}

function StorefrontContent() {
  const { slug } = useParams<{ slug: string }>();
  const [store, setStore] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState(false);

  useEffect(() => {
    apiFetch<{ seller: StoreData }>(`/products/store/${slug}`)
      .then((res) => setStore(res.seller))
      .catch(() => setStore(null))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-900" />
        ) : !store ? (
          <p className="text-slate-400">Storefront not found.</p>
        ) : (
          <>
            <div className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70">
              {store.bannerUrl ? (
                <img
                  src={store.bannerUrl}
                  alt={store.storeName}
                  className="h-44 w-full object-cover sm:h-56"
                />
              ) : (
                <div className="h-36 w-full bg-gradient-to-r from-indigo-950 via-violet-950 to-slate-900" />
              )}
              <div className="flex flex-wrap items-center gap-4 p-6">
                {store.logoUrl ? (
                  <img
                    src={store.logoUrl}
                    alt={store.storeName}
                    className="h-16 w-16 rounded-2xl border border-slate-700 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-2xl font-bold text-white">
                    {store.storeName[0]}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-bold text-white">{store.storeName}</h1>
                    {store.isPlatformOwner && (
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                        Official Store
                      </span>
                    )}
                    {store.isVerified && (
                      <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                        ✓ Verified
                      </span>
                    )}
                  </div>
                  {store.bio && <p className="mt-1 text-sm text-slate-400">{store.bio}</p>}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!getToken()) {
                      window.location.href = '/login';
                      return;
                    }
                    const res = await apiFetch<{ following: boolean }>(
                      `/products/store/${store.slug}/follow`,
                      { method: 'POST' }
                    );
                    setFollowing(res.following);
                  }}
                  className={`ml-auto rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    following
                      ? 'border border-indigo-500 bg-indigo-600/20 text-indigo-300'
                      : 'bg-indigo-600 text-white hover:bg-indigo-500'
                  }`}
                >
                  {following ? '✓ Following' : '+ Follow Store'}
                </button>
              </div>
            </div>

            <h2 className="mt-10 text-xl font-bold text-white">
              Products ({store.products.length})
            </h2>
            <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {store.products.map((p) => (
                <Link
                  key={p.id}
                  href={`/products/${p.slug}`}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 transition hover:border-indigo-500"
                >
                  <img
                    src={p.thumbnailUrl}
                    alt={p.title}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="p-5">
                    <h3 className="font-semibold text-white">{p.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.shortDescription}</p>
                    <p className="mt-3 text-base font-bold text-indigo-400">₹{p.price}</p>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
