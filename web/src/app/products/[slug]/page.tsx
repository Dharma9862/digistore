'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import FlashSaleTimer from '@/components/FlashSaleTimer';
import { API_URL, apiFetch, getToken, Product } from '@/lib/api';
import { useCurrency } from '@/lib/useCurrency';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <ProductDetailContent />
    </Suspense>
  );
}

function ProductDetailContent() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);
  const [message, setMessage] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [reviewSummary, setReviewSummary] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  const [activeImage, setActiveImage] = useState('');
  const [recommended, setRecommended] = useState<Product[]>([]);
  const { formatPrice } = useCurrency();

  useEffect(() => {
    apiFetch<{ product: Product }>(`/products/${slug}`)
      .then((res) => {
        const p = res.product;
        setProduct(p);
        setActiveImage(p.thumbnailUrl);
        try {
          const raw = localStorage.getItem('dm_recently_viewed');
          const list = raw ? (JSON.parse(raw) as Array<Record<string, string>>) : [];
          const next = [
            { slug: p.slug, title: p.title, price: p.price, thumbnailUrl: p.thumbnailUrl },
            ...list.filter((x) => x.slug !== p.slug),
          ].slice(0, 6);
          localStorage.setItem('dm_recently_viewed', JSON.stringify(next));
        } catch {}
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));

    apiFetch<{ products: Product[] }>('/products?limit=4&sort=popular')
      .then((res) => setRecommended(res.products))
      .catch(() => {});
  }, [slug]);

  const handleBuyNow = async () => {
    if (!product) return;
    if (!getToken()) {
      router.push('/login');
      return;
    }
    setBuying(true);
    setMessage('');

    try {
      const isPhysical = product.productType === 'PHYSICAL';
      if (isPhysical && (!fullName.trim() || !phone.trim() || !addressLine.trim())) {
        setMessage('Please fill in your shipping address for physical delivery.');
        setBuying(false);
        return;
      }

      const res = await apiFetch<{
        order: { id: string; status: string };
        razorpay: { keyId: string; orderId: string; amount: number; currency: string };
      }>('/orders/create-razorpay-order', {
        method: 'POST',
        body: JSON.stringify({
          productIds: [product.id],
          ...(isPhysical
            ? { shippingAddress: { fullName, phone, addressLine, city, postalCode } }
            : {}),
        }),
      });

      if (res.order.status === 'PAID') {
        router.push('/dashboard?payment=success');
        return;
      }

      if (!window.Razorpay || !res.razorpay.keyId) {
        await apiFetch('/orders/verify-payment', {
          method: 'POST',
          body: JSON.stringify({
            orderId: res.order.id,
            razorpayOrderId: res.razorpay.orderId,
            razorpayPaymentId: `pay_dev_${Date.now()}`,
            razorpaySignature: 'dev_sig',
          }),
        });
        router.push('/dashboard?payment=success');
        return;
      }

      const rzp = new window.Razorpay({
        key: res.razorpay.keyId,
        amount: res.razorpay.amount,
        currency: res.razorpay.currency,
        name: 'DigiMarket',
        description: product.title,
        order_id: res.razorpay.orderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch('/orders/verify-payment', {
              method: 'POST',
              body: JSON.stringify({
                orderId: res.order.id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            router.push('/dashboard?payment=success');
          } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Payment verification failed');
          } finally {
            setBuying(false);
          }
        },
        modal: {
          ondismiss: () => setBuying(false),
        },
        theme: { color: '#4f46e5' },
      });
      rzp.open();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        {loading ? (
          <div className="h-96 animate-pulse rounded-2xl bg-slate-900" />
        ) : !product ? (
          <p className="text-slate-400">Product not found.</p>
        ) : (
          <>
            <div className="grid gap-10 lg:grid-cols-5">
              <div className="lg:col-span-3">
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                  <img
                    src={activeImage || product.thumbnailUrl}
                    alt={product.title}
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>

                {product.previewImages && product.previewImages.length > 0 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {[product.thumbnailUrl, ...product.previewImages].map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setActiveImage(img)}
                        className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border ${
                          activeImage === img ? 'border-indigo-500' : 'border-slate-800'
                        }`}
                      >
                        <img src={img} alt="Preview" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}

                {product.videoUrl && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-3">
                    <p className="mb-2 text-xs font-semibold text-slate-300">Video Preview</p>
                    <video src={product.videoUrl} controls className="w-full rounded-xl" />
                  </div>
                )}

                <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold text-white">About this product</h2>
                    <button
                      type="button"
                      disabled={summarizing}
                      onClick={async () => {
                        setSummarizing(true);
                        try {
                          const res = await apiFetch<{ summary: string }>(
                            `/ai/summarize-reviews/${product.id}`,
                            { method: 'POST' }
                          );
                          setReviewSummary(res.summary);
                        } finally {
                          setSummarizing(false);
                        }
                      }}
                      className="rounded-lg bg-violet-600/20 px-3 py-1.5 text-xs font-semibold text-violet-300 hover:bg-violet-600/30"
                    >
                      {summarizing ? 'Summarizing...' : '✨ AI Review Summary'}
                    </button>
                  </div>
                  {reviewSummary && (
                    <div className="mt-4 whitespace-pre-line rounded-xl border border-violet-500/30 bg-violet-950/20 p-4 text-xs text-slate-200">
                      {reviewSummary}
                    </div>
                  )}
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                    {product.description}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-2">
                <div className="sticky top-24 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <Link
                      href={`/store/${product.seller.slug}`}
                      className="hover:text-indigo-400"
                    >
                      {product.seller.storeName}
                    </Link>
                    <span className="rounded-full border border-slate-700 px-2.5 py-0.5">
                      {product.licenseType} LICENSE
                    </span>
                  </div>

                  <h1 className="mt-3 text-2xl font-bold text-white">{product.title}</h1>
                  <p className="mt-2 text-sm text-slate-400">{product.shortDescription}</p>

                  <div className="mt-6 flex items-baseline gap-3">
                    <span className="text-3xl font-extrabold text-white">
                      {formatPrice(product.flashSalePrice || product.price)}
                    </span>
                    {(product.flashSalePrice || product.compareAtPrice) && (
                      <span className="text-sm text-slate-500 line-through">
                        {formatPrice(product.flashSalePrice ? product.price : product.compareAtPrice!)}
                      </span>
                    )}
                    {product.flashSalePrice && (
                      <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                        FLASH SALE
                      </span>
                    )}
                  </div>
                  {product.flashSaleEndsAt && (
                    <div className="mt-2">
                      <FlashSaleTimer endsAt={product.flashSaleEndsAt} />
                    </div>
                  )}
                  {product.wholesaleMinQty && product.wholesalePrice && (
                    <p className="mt-2 text-xs text-emerald-300">
                      Wholesale: Buy {product.wholesaleMinQty}+ units for ₹{product.wholesalePrice}{' '}
                      each
                    </p>
                  )}

                  {message && (
                    <p className="mt-3 rounded-lg bg-indigo-500/10 p-2.5 text-xs text-indigo-200">
                      {message}
                    </p>
                  )}

                  {product.productType === 'PHYSICAL' && (
                    <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                      <p className="text-xs font-semibold text-amber-300">
                        Physical Delivery Address
                      </p>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Recipient Full Name"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                      />
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone Number"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                      />
                      <input
                        value={addressLine}
                        onChange={(e) => setAddressLine(e.target.value)}
                        placeholder="Street Address"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="City"
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                        />
                        <input
                          value={postalCode}
                          onChange={(e) => setPostalCode(e.target.value)}
                          placeholder="PIN / ZIP"
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    onClick={handleBuyNow}
                    disabled={buying}
                    className="mt-6 w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {buying ? 'Processing...' : 'Buy Now'}
                  </button>

                  {product.seller.hasWhatsappHelpline && (
                    <a
                      href={`${API_URL}/products/${product.slug}/whatsapp`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                    >
                      <span>WhatsApp Helpline</span>
                    </a>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!getToken()) {
                          router.push('/login');
                          return;
                        }
                        await apiFetch('/cart/add', {
                          method: 'POST',
                          body: JSON.stringify({ productId: product.id, quantity: 1 }),
                        });
                        setMessage('Added to cart!');
                      }}
                      className="rounded-xl border border-slate-700 py-2.5 text-xs font-semibold text-white hover:border-indigo-500"
                    >
                      + Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!getToken()) {
                          router.push('/login');
                          return;
                        }
                        const res = await apiFetch<{ wishlisted: boolean }>(
                          '/cart/wishlist/toggle',
                          {
                            method: 'POST',
                            body: JSON.stringify({ productId: product.id }),
                          }
                        );
                        setMessage(
                          res.wishlisted ? 'Saved to wishlist ♥' : 'Removed from wishlist'
                        );
                      }}
                      className="rounded-xl border border-slate-700 py-2.5 text-xs font-semibold text-pink-300 hover:border-pink-500"
                    >
                      ♥ Wishlist
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const shareUrl = window.location.href;
                        if (navigator.share) {
                          await navigator.share({ title: product.title, url: shareUrl });
                        } else {
                          await navigator.clipboard.writeText(shareUrl);
                          setMessage('Product link copied to clipboard!');
                        }
                      }}
                      className="col-span-2 rounded-xl border border-slate-800 py-2 text-xs font-medium text-slate-300 hover:border-slate-600"
                    >
                      ↗ Share Product
                    </button>
                  </div>

                  {product.demoUrl && (
                    <a
                      href={product.demoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 block w-full rounded-xl border border-slate-700 py-3 text-center text-sm font-medium text-slate-200 transition hover:border-indigo-500"
                    >
                      Live Preview ↗
                    </a>
                  )}

                  <dl className="mt-6 space-y-2.5 border-t border-slate-800 pt-5 text-xs text-slate-400">
                    <div className="flex justify-between">
                      <dt>Version</dt>
                      <dd className="text-slate-200">v{product.version}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Type</dt>
                      <dd className="text-slate-200">{product.productType || 'DIGITAL'}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{product.productType === 'PHYSICAL' ? 'Stock' : 'File'}</dt>
                      <dd className="text-slate-200">
                        {product.productType === 'PHYSICAL'
                          ? `${product.stockQuantity ?? 0} available`
                          : product.fileName || 'Digital File'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Downloads</dt>
                      <dd className="text-slate-200">{product.downloadsCount}</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    onClick={async () => {
                      const reporterEmail = prompt('Your email for DMCA/copyright report:');
                      const reason = prompt('Describe the copyright/policy issue:');
                      if (!reporterEmail || !reason) return;
                      await apiFetch(`/products/${product.id}/report-copyright`, {
                        method: 'POST',
                        body: JSON.stringify({ reporterEmail, reason }),
                      });
                      setMessage('Copyright report submitted to platform owner.');
                    }}
                    className="mt-4 w-full text-center text-[11px] text-slate-500 underline hover:text-red-400"
                  >
                    Report Copyright / Policy Issue
                  </button>
                </div>
              </div>
            </div>

            {recommended.length > 0 && (
              <section className="mt-14 border-t border-slate-800/80 pt-10">
                <h2 className="text-lg font-bold text-white">Recommended Products</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {recommended
                    .filter((r) => r.id !== product.id)
                    .map((r) => (
                      <Link
                        key={r.id}
                        href={`/products/${r.slug}`}
                        className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 transition hover:border-indigo-500"
                      >
                        <img
                          src={r.thumbnailUrl}
                          alt={r.title}
                          className="h-28 w-full rounded-lg object-cover"
                        />
                        <p className="mt-2 line-clamp-1 text-xs font-semibold text-white">
                          {r.title}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-indigo-400">₹{r.price}</p>
                      </Link>
                    ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
