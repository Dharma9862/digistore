'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Testimonials from '@/components/Testimonials';
import { API_URL, apiFetch, getToken, Product, User } from '@/lib/api';

interface LibraryOrder {
  id: string;
  orderNumber: string;
  totalAmount: string;
  createdAt: string;
  items: Array<{
    id: string;
    licenseKey: string;
    downloadCount: number;
    maxDownloads: number;
    product: {
      title: string;
      fileName: string;
      version: string;
      thumbnailUrl: string;
    };
  }>;
}

interface SellerDashboard {
  seller: {
    storeName: string;
    isPlatformOwner?: boolean;
    availableBalance: string;
    pendingBalance: string;
    totalEarned: string;
    payoutMethod: 'UPI' | 'BANK';
    upiId?: string;
    physicalSubscriptionActive?: boolean;
    physicalSubscriptionPlan?: string | null;
    physicalSubscriptionEndsAt?: string | null;
  };
  stats: { productsCount: number; totalSales: number };
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<'library' | 'seller'>('library');
  const [orders, setOrders] = useState<LibraryOrder[]>([]);
  const [sellerDash, setSellerDash] = useState<SellerDashboard | null>(null);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  // Upload form
  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('499');
  const [thumbnailUrl, setThumbnailUrl] = useState(
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=900&auto=format&fit=crop'
  );
  const [file, setFile] = useState<File | null>(null);
  const [upiId, setUpiId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('500');
  const [aiProvider, setAiProvider] = useState<'auto' | 'gemini' | 'openai'>('auto');
  const [aiLoading, setAiLoading] = useState(false);
  const [productType, setProductType] = useState<'DIGITAL' | 'PHYSICAL'>('DIGITAL');
  const [stockQuantity, setStockQuantity] = useState('25');
  const [shippingInfo, setShippingInfo] = useState('Ships within 2-3 business days');
  const [referralInfo, setReferralInfo] = useState<{
    referralCode: string;
    loyaltyPoints: number;
    emailVerified: boolean;
    referralsCount: number;
  } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [profileName, setProfileName] = useState('');

  const loadData = async () => {
    try {
      const me = await apiFetch<{ user: User }>('/auth/me');
      setUser(me.user);
      setProfileName(me.user.name);
      const [lib, refRes] = await Promise.all([
        apiFetch<{ orders: LibraryOrder[] }>('/orders/my-library'),
        apiFetch<{
          referralCode: string;
          loyaltyPoints: number;
          emailVerified: boolean;
          referralsCount: number;
        }>('/auth/referral'),
      ]);
      setOrders(lib.orders);
      setReferralInfo(refRes);

      if (me.user.role === 'SELLER' || me.user.role === 'ADMIN') {
        const [dash, mine] = await Promise.all([
          apiFetch<SellerDashboard>('/seller/dashboard'),
          apiFetch<{ products: Product[] }>('/products/seller/mine'),
        ]);
        setSellerDash(dash);
        setUpiId(dash.seller.upiId || '');
        setMyProducts(mine.products);
      }
    } catch {
      router.push('/login');
    }
  };

  useEffect(() => {
    if (!getToken()) {
      router.push('/login');
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const t = setTimeout(() => {
      if (params.get('payment') === 'success') {
        setStatusMsg('Payment successful! Your purchased items are ready in your library below.');
      }
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleDownload = async (itemId: string) => {
    try {
      const res = await apiFetch<{ downloadUrl: string }>(`/orders/items/${itemId}/download`);
      window.open(res.downloadUrl, '_blank');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleGenerateAiCopy = async () => {
    if (!title.trim()) {
      setStatusMsg('Enter a Product Title first so AI can write the listing.');
      return;
    }
    setAiLoading(true);
    setStatusMsg('');
    try {
      const res = await apiFetch<{
        provider: string;
        shortDescription: string;
        description: string;
      }>('/ai/generate-listing', {
        method: 'POST',
        body: JSON.stringify({ title, provider: aiProvider }),
      });
      setShortDescription(res.shortDescription);
      setDescription(res.description);
      setStatusMsg(`Listing copy generated with ${res.provider.toUpperCase()}!`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'AI generation failed');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubscribePhysical = async (plan: 'MONTHLY' | 'YEARLY') => {
    try {
      const res = await apiFetch<{
        subscription: { id: string };
        razorpay: { keyId: string; orderId: string; amount: number; currency: string };
      }>('/seller/subscription/create-order', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });

      await apiFetch('/seller/subscription/verify', {
        method: 'POST',
        body: JSON.stringify({
          subscriptionId: res.subscription.id,
          razorpayOrderId: res.razorpay.orderId,
          razorpayPaymentId: `sub_pay_${Date.now()}`,
          razorpaySignature: 'dev_sig',
        }),
      });
      setStatusMsg(`Physical Seller (${plan}) subscription activated! Redirecting to Seller Studio...`);
      router.push('/seller?subscription=active');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Subscription failed');
    }
  };

  const handleUploadProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (productType === 'DIGITAL' && !file) {
      setStatusMsg('Please select a ZIP/PDF digital product file');
      return;
    }
    const fd = new FormData();
    fd.append('title', title);
    fd.append('shortDescription', shortDescription);
    fd.append('description', description);
    fd.append('price', price);
    fd.append('thumbnailUrl', thumbnailUrl);
    fd.append('productType', productType);
    if (productType === 'PHYSICAL') {
      fd.append('stockQuantity', stockQuantity);
      fd.append('shippingInfo', shippingInfo);
    } else if (file) {
      fd.append('file', file);
    }

    try {
      await apiFetch('/products', { method: 'POST', body: fd });
      setStatusMsg('Product uploaded successfully!');
      setTitle('');
      setShortDescription('');
      setDescription('');
      setFile(null);
      loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const handleSaveUpiAndRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/seller/payout-settings', {
        method: 'PUT',
        body: JSON.stringify({ payoutMethod: 'UPI', upiId }),
      });
      await apiFetch('/seller/payouts/request', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payoutAmount) }),
      });
      setStatusMsg('Payout requested! Platform owner will process it shortly.');
      loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Payout request failed');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">
              Welcome, {user?.name || 'Creator'}
            </h1>
            <p className="text-sm text-slate-400">
              Manage your purchased digital products, licenses, and creator store
            </p>
          </div>
          <div className="flex gap-2 rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              onClick={() => setTab('library')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                tab === 'library' ? 'bg-indigo-600 text-white' : 'text-slate-400'
              }`}
            >
              My Library
            </button>
            {(user?.role === 'SELLER' || user?.role === 'ADMIN') && (
              <button
                onClick={() => setTab('seller')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  tab === 'seller' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                Seller Studio
              </button>
            )}
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3 text-sm text-indigo-200">
            {statusMsg}
          </div>
        )}

        {referralInfo && (
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-xs text-slate-400">Loyalty Points</p>
              <p className="mt-1 text-xl font-bold text-amber-400">
                {referralInfo.loyaltyPoints} pts
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-xs text-slate-400">
                Affiliate &amp; Referral Code ({referralInfo.referralsCount} referrals)
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-bold text-indigo-300">
                  {referralInfo.referralCode}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/login?mode=register&ref=${referralInfo.referralCode}`;
                    await navigator.clipboard.writeText(url);
                    setStatusMsg('Affiliate referral link copied! (+50 pts per signup)');
                  }}
                  className="rounded bg-indigo-600/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-600/30"
                >
                  Copy Link
                </button>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <p className="text-xs text-slate-400">Email Verification</p>
              {referralInfo.emailVerified ? (
                <p className="mt-1 text-sm font-semibold text-emerald-400">✓ Verified</p>
              ) : (
                <div className="mt-1 flex gap-2">
                  {!otpSent ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user?.email) return;
                        const res = await apiFetch<{ devOtpPreview?: string }>('/auth/send-otp', {
                          method: 'POST',
                          body: JSON.stringify({ email: user.email }),
                        });
                        setOtpSent(true);
                        setStatusMsg(
                          res.devOtpPreview
                            ? `OTP sent (Dev preview: ${res.devOtpPreview})`
                            : 'OTP sent to your email.'
                        );
                      }}
                      className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Verify via OTP
                    </button>
                  ) : (
                    <>
                      <input
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="6-digit OTP"
                        className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!user?.email) return;
                          await apiFetch('/auth/verify-otp', {
                            method: 'POST',
                            body: JSON.stringify({ email: user.email, code: otpInput }),
                          });
                          setStatusMsg('Email verified!');
                          loadData();
                        }}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Confirm
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
          <span className="text-xs font-semibold text-slate-300">Edit Profile Name:</span>
          <input
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              await apiFetch('/auth/profile', {
                method: 'PATCH',
                body: JSON.stringify({ name: profileName }),
              });
              setStatusMsg('Profile updated!');
              loadData();
            }}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-slate-700"
          >
            Save Profile
          </button>
          <button
            type="button"
            onClick={async () => {
              await apiFetch('/auth/membership', {
                method: 'POST',
                body: JSON.stringify({ plan: 'PRO' }),
              });
              setStatusMsg('DigiMarket PRO Membership activated!');
              loadData();
            }}
            className="ml-auto rounded-lg bg-amber-600/20 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-600/30"
          >
            ★ Upgrade to PRO Membership
          </button>
        </div>

        {tab === 'library' ? (
          <div className="mt-8 space-y-4">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 p-12 text-center text-slate-400">
                No purchases yet. Explore the marketplace to download your first digital product.
              </div>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>Order #{order.orderNumber}</span>
                    <div className="flex items-center gap-3">
                      <span>Paid ₹{order.totalAmount}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const token = getToken();
                          const res = await fetch(`${API_URL}/orders/${order.id}/invoice/pdf`, {
                            headers: token ? { Authorization: `Bearer ${token}` } : {},
                          });
                          if (!res.ok) return;
                          const blob = await res.blob();
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `INV-${order.orderNumber}.pdf`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="rounded bg-slate-800 px-2.5 py-1 text-indigo-300 hover:text-white"
                      >
                        Download GST PDF
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const reason = prompt('Reason for return / refund request:');
                          if (!reason) return;
                          await apiFetch('/returns', {
                            method: 'POST',
                            body: JSON.stringify({ orderId: order.id, reason }),
                          });
                          setStatusMsg('Return / refund request submitted.');
                        }}
                        className="rounded bg-slate-800 px-2.5 py-1 text-amber-300 hover:text-white"
                      >
                        Return / Refund
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 space-y-3">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                      >
                        <div>
                          <p className="font-semibold text-white">{item.product.title}</p>
                          <p className="mt-1 font-mono text-xs text-indigo-300">
                            License: {item.licenseKey}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Downloads: {item.downloadCount}/{item.maxDownloads}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDownload(item.id)}
                          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                        >
                          Download ({item.product.fileName})
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="mt-8 space-y-8">
              {/* Wallet Cards */}
            {sellerDash && (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <p className="text-xs text-slate-400">Available for Payout</p>
                    <p className="mt-2 text-2xl font-bold text-emerald-400">
                      ₹{sellerDash.seller.availableBalance}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <p className="text-xs text-slate-400">Total Earned</p>
                    <p className="mt-2 text-2xl font-bold text-white">
                      ₹{sellerDash.seller.totalEarned}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                    <p className="text-xs text-slate-400">Total Sales</p>
                    <p className="mt-2 text-2xl font-bold text-indigo-400">
                      {sellerDash.stats.totalSales}
                    </p>
                  </div>
                </div>

                {/* Physical Seller Subscription Banner */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Physical Product Selling Subscription
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {sellerDash.seller.isPlatformOwner
                        ? 'Platform Owner: Physical & Digital selling unlocked.'
                        : sellerDash.seller.physicalSubscriptionActive
                          ? `Active (${sellerDash.seller.physicalSubscriptionPlan}) — valid until ${
                              sellerDash.seller.physicalSubscriptionEndsAt
                                ? new Date(
                                    sellerDash.seller.physicalSubscriptionEndsAt
                                  ).toLocaleDateString()
                                : 'Active'
                            }`
                          : 'Digital products are free to list. Subscribe to unlock selling physical products.'}
                    </p>
                  </div>
                  {!sellerDash.seller.isPlatformOwner &&
                    !sellerDash.seller.physicalSubscriptionActive && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSubscribePhysical('MONTHLY')}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                        >
                          Monthly ₹499
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubscribePhysical('YEARLY')}
                          className="rounded-xl border border-indigo-500 px-4 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/10"
                        >
                          Yearly ₹4,999
                        </button>
                      </div>
                    )}
                </div>
              </>
            )}

            <div className="grid gap-8 lg:grid-cols-2">
              {/* Upload Product */}
              <form
                onSubmit={handleUploadProduct}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-white">Upload New Digital Product</h2>
                  <div className="flex items-center gap-2">
                    <select
                      value={aiProvider}
                      onChange={(e) => setAiProvider(e.target.value as 'auto' | 'gemini' | 'openai')}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="auto">AI: Auto</option>
                      <option value="gemini">Gemini</option>
                      <option value="openai">ChatGPT</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleGenerateAiCopy}
                      disabled={aiLoading}
                      className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                    >
                      {aiLoading ? 'Writing...' : '✨ AI Write Copy'}
                    </button>
                  </div>
                </div>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Next.js SaaS Boilerplate Pro"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  required
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="One-line summary shown on product cards"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe features, included files, and license terms..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="Price (INR)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                  />
                  <input
                    required
                    type="url"
                    value={thumbnailUrl}
                    onChange={(e) => setThumbnailUrl(e.target.value)}
                    placeholder="Cover Image URL"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
                  <button
                    type="button"
                    onClick={() => setProductType('DIGITAL')}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      productType === 'DIGITAL' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Digital Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductType('PHYSICAL')}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      productType === 'PHYSICAL' ? 'bg-amber-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Physical (Subscription)
                  </button>
                </div>
                {productType === 'PHYSICAL' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={1}
                      value={stockQuantity}
                      onChange={(e) => setStockQuantity(e.target.value)}
                      placeholder="Stock Quantity"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                    />
                    <input
                      value={shippingInfo}
                      onChange={(e) => setShippingInfo(e.target.value)}
                      placeholder="Shipping / Delivery Time"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                ) : (
                  <input
                    required
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-300"
                  />
                )}
                <button className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-500">
                  Publish Product
                </button>
              </form>

              {/* Payout Request */}
              <form
                onSubmit={handleSaveUpiAndRequestPayout}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
              >
                <h2 className="text-lg font-semibold text-white">Request Payout (UPI)</h2>
                <p className="text-xs text-slate-400">
                  Earnings are collected via Razorpay by the platform and settled to your UPI/Bank.
                </p>
                <input
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="Enter UPI ID (e.g., creator@okicici)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  required
                  type="number"
                  min={100}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="Amount (min ₹100)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
                <button className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-500">
                  Request Payout
                </button>

                <div className="border-t border-slate-800 pt-4">
                  <h3 className="text-sm font-semibold text-white">Your Listed Products</h3>
                  <ul className="mt-2 space-y-2 text-xs text-slate-300">
                    {myProducts.map((p) => (
                      <li key={p.id} className="flex justify-between">
                        <span>{p.title}</span>
                        <span className="rounded bg-slate-800 px-2 py-0.5">{p.status}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </form>
            </div>
          </div>
        )}

        <Testimonials />
      </main>
    </div>
  );
}
