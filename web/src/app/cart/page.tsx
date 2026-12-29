'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken, Product } from '@/lib/api';
import { useCurrency } from '@/lib/useCurrency';

interface CartRow {
  id: string;
  quantity: number;
  product: Product;
}

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartRow[]>([]);
  const [couponCode, setCouponCode] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [appliedCode, setAppliedCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'COD'>('RAZORPAY');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const { formatPrice } = useCurrency();

  const loadCart = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: CartRow[] }>('/cart');
      setItems(res.items);
    } catch {
      router.push('/login');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!getToken()) {
      router.push('/login');
      return;
    }
    const t = setTimeout(() => {
      void loadCart();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const subtotal = items.reduce((s, r) => s + Number(r.product.price) * r.quantity, 0);
  const taxable = Math.max(0, subtotal - discountAmount);
  const hasPhysical = items.some((r) => r.product.productType === 'PHYSICAL');
  const shippingFee = hasPhysical ? (subtotal >= 1999 ? 0 : 49) : 0;
  const gstAmount = Number((taxable * 0.18).toFixed(2));
  const grandTotal = Number((taxable + gstAmount + shippingFee).toFixed(2));
  const allPhysical = items.length > 0 && items.every((r) => r.product.productType === 'PHYSICAL');

  const handleApplyCoupon = async () => {
    setMessage('');
    try {
      const res = await apiFetch<{ coupon: { code: string; discountAmount: number } }>(
        '/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponCode, subtotal }),
        }
      );
      setDiscountAmount(res.coupon.discountAmount);
      setAppliedCode(res.coupon.code);
      setMessage(`Coupon ${res.coupon.code} applied (-₹${res.coupon.discountAmount})`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  const handleRemove = async (id: string) => {
    await apiFetch(`/cart/${id}`, { method: 'DELETE' });
    loadCart();
  };

  const handleCheckout = async () => {
    if (items.length === 0) return;
    setMessage('');
    try {
      const res = await apiFetch<{
        order: { id: string; status: string };
        razorpay: { keyId: string; orderId: string; amount: number; currency: string };
      }>('/orders/create-razorpay-order', {
        method: 'POST',
        body: JSON.stringify({
          productIds: items.map((i) => i.product.id),
          couponCode: appliedCode || undefined,
          paymentMethod,
          ...(hasPhysical
            ? { shippingAddress: { fullName, phone, addressLine, city, postalCode } }
            : {}),
        }),
      });

      if (paymentMethod === 'COD' || res.order.status === 'PAID') {
        await apiFetch('/cart/clear/all', { method: 'DELETE' }).catch(() => {});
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
        await apiFetch('/cart/clear/all', { method: 'DELETE' }).catch(() => {});
        router.push('/dashboard?payment=success');
        return;
      }

      const rzp = new window.Razorpay({
        key: res.razorpay.keyId,
        amount: res.razorpay.amount,
        currency: res.razorpay.currency,
        name: 'DigiMarket',
        description: `Order (${items.length} items)`,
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
            await apiFetch('/cart/clear/all', { method: 'DELETE' }).catch(() => {});
            router.push('/dashboard?payment=success');
          } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Payment verification failed');
          }
        },
      });
      rzp.open();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Checkout failed');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-white">Shopping Cart</h1>

        {message && (
          <div className="mt-4 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3 text-xs text-indigo-200">
            {message}
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-40 animate-pulse rounded-2xl bg-slate-900" />
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-800 p-12 text-center text-slate-400">
            Your cart is empty.
          </div>
        ) : (
          <div className="mt-6 grid gap-8 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-3">
              {items.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
                >
                  <div>
                    <p className="font-semibold text-white">{row.product.title}</p>
                    <p className="text-xs text-slate-400">
                      ₹{row.product.price} × {row.quantity} •{' '}
                      {row.product.productType || 'DIGITAL'}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemove(row.id)}
                    className="text-xs text-red-400 hover:text-red-300"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 lg:col-span-2">
              <h2 className="text-base font-semibold text-white">Order Summary</h2>

              <div className="flex gap-2">
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Coupon Code"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white uppercase"
                />
                <button
                  onClick={handleApplyCoupon}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-indigo-300"
                >
                  Apply
                </button>
              </div>

              <div className="space-y-1.5 border-t border-slate-800 pt-3 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount ({appliedCode})</span>
                    <span>-{formatPrice(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>GST (18%)</span>
                  <span>{formatPrice(gstAmount)}</span>
                </div>
                {hasPhysical && (
                  <div className="flex justify-between">
                    <span>Shipping</span>
                    <span>{shippingFee === 0 ? 'Free' : formatPrice(shippingFee)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 text-base font-bold text-white">
                  <span>Total</span>
                  <span>{formatPrice(grandTotal)}</span>
                </div>
              </div>

              {allPhysical && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setPaymentMethod('RAZORPAY')}
                    className={`rounded-lg py-2 text-xs font-semibold ${
                      paymentMethod === 'RAZORPAY'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-700 text-slate-400'
                    }`}
                  >
                    Razorpay
                  </button>
                  <button
                    onClick={() => setPaymentMethod('COD')}
                    className={`rounded-lg py-2 text-xs font-semibold ${
                      paymentMethod === 'COD'
                        ? 'bg-amber-600 text-white'
                        : 'border border-slate-700 text-slate-400'
                    }`}
                  >
                    Cash on Delivery
                  </button>
                </div>
              )}

              {hasPhysical && (
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    placeholder="Street Address"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                    <input
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="PIN / ZIP"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={handleCheckout}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                {paymentMethod === 'COD' ? 'Place COD Order' : 'Buy Now'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
