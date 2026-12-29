'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken, Product, User } from '@/lib/api';

interface SellerDashboard {
  seller: {
    storeName: string;
    slug?: string;
    bio?: string;
    logoUrl?: string;
    bannerUrl?: string;
    isPlatformOwner?: boolean;
    isVerified?: boolean;
    hasWhatsappHelpline?: boolean;
    availableBalance: string;
    pendingBalance: string;
    totalEarned: string;
    payoutMethod: 'UPI' | 'BANK';
    upiId?: string;
    physicalSubscriptionActive?: boolean;
    physicalSubscriptionPlan?: string | null;
    physicalSubscriptionEndsAt?: string | null;
  };
  platformAdminWhatsapp?: string | null;
  stats: { productsCount: number; totalSales: number };
  recentSales: Array<{
    id: string;
    sellerEarning: string;
    platformCommission: string;
    createdAt: string;
    product: { title: string };
    order: { orderNumber: string };
  }>;
  payouts: Array<{
    id: string;
    amount: string;
    status: string;
    payoutMethod: string;
    requestedAt: string;
    transactionRef?: string | null;
  }>;
}

export default function SellerPanelPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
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
  const [whatsappHelpline, setWhatsappHelpline] = useState('');
  const [aiProvider, setAiProvider] = useState<'auto' | 'gemini' | 'openai'>('auto');
  const [aiLoading, setAiLoading] = useState(false);
  const [productType, setProductType] = useState<'DIGITAL' | 'PHYSICAL'>('DIGITAL');
  const [stockQuantity, setStockQuantity] = useState('25');
  const [shippingInfo, setShippingInfo] = useState('Ships within 2-3 business days');
  const [barcode, setBarcode] = useState('');
  const [weightGrams, setWeightGrams] = useState('500');
  const [dimensions, setDimensions] = useState('');
  const [extraFiles, setExtraFiles] = useState<FileList | null>(null);
  const [lowStock, setLowStock] = useState<
    Array<{ id: string; title: string; stockQuantity: number; lowStockAlertAt: number }>
  >([]);
  const [customers, setCustomers] = useState<
    Array<{ id: string; name: string; email: string; ordersCount: number; totalSpent: number }>
  >([]);
  const [warehouses, setWarehouses] = useState<
    Array<{ id: string; name: string; city: string; address: string }>
  >([]);
  const [whName, setWhName] = useState('');
  const [whCity, setWhCity] = useState('');
  const [whAddress, setWhAddress] = useState('');
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [categoryId, setCategoryId] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [copilotWorkflow, setCopilotWorkflow] = useState<
    | 'pricing_strategy'
    | 'category_and_tags'
    | 'launch_marketing'
    | 'buyer_support_reply'
    | 'sales_forecast'
    | 'store_description'
    | 'translate_listing'
  >('pricing_strategy');
  const [copilotContext, setCopilotContext] = useState('');
  const [copilotOutput, setCopilotOutput] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponPercent, setCouponPercent] = useState('20');
  const [storeBio, setStoreBio] = useState('');
  const [storeLogoUrl, setStoreLogoUrl] = useState('');
  const [storeBannerUrl, setStoreBannerUrl] = useState('');
  const [csvText, setCsvText] = useState('');

  const loadData = async () => {
    try {
      const me = await apiFetch<{ user: User }>('/auth/me');
      setUser(me.user);
      if (me.user.role !== 'SELLER' && me.user.role !== 'ADMIN') {
        router.push('/dashboard');
        return;
      }

      const [dash, mine, cats, lowRes, custRes, whRes] = await Promise.all([
        apiFetch<SellerDashboard>('/seller/dashboard'),
        apiFetch<{ products: Product[] }>('/products/seller/mine'),
        apiFetch<{ categories: Array<{ id: string; name: string }> }>('/products/categories'),
        apiFetch<{
          lowStock: Array<{
            id: string;
            title: string;
            stockQuantity: number;
            lowStockAlertAt: number;
          }>;
        }>('/seller/low-stock'),
        apiFetch<{
          customers: Array<{
            id: string;
            name: string;
            email: string;
            ordersCount: number;
            totalSpent: number;
          }>;
        }>('/seller/customers'),
        apiFetch<{
          warehouses: Array<{ id: string; name: string; city: string; address: string }>;
        }>('/integrations/warehouses'),
      ]);
      setSellerDash(dash);
      setUpiId(dash.seller.upiId || '');
      setStoreBio(dash.seller.bio || '');
      setStoreLogoUrl(dash.seller.logoUrl || '');
      setStoreBannerUrl(dash.seller.bannerUrl || '');
      setMyProducts(mine.products);
      setCategories(cats.categories);
      setLowStock(lowRes.lowStock);
      setCustomers(custRes.customers);
      setWarehouses(whRes.warehouses);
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
      if (params.get('subscription') === 'active') {
        setStatusMsg('Seller plan activated! You can now list digital and physical products.');
      }
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, []);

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

  const handleSubscribePhysical = async (
    plan: 'MONTHLY' | 'YEARLY' | 'STARTER_499' | 'GROWTH_699' | 'PRO_999' | 'ENTERPRISE_1999'
  ) => {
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
      setStatusMsg(`Physical Seller (${plan}) subscription activated!`);
      loadData();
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
    if (categoryId) fd.append('categoryId', categoryId);
    fd.append('productType', productType);
    if (productType === 'PHYSICAL') {
      fd.append('stockQuantity', stockQuantity);
      fd.append('shippingInfo', shippingInfo);
      if (barcode.trim()) fd.append('barcode', barcode.trim());
      if (weightGrams) fd.append('weightGrams', weightGrams);
      if (dimensions.trim()) fd.append('dimensions', dimensions.trim());
    } else {
      if (file) fd.append('file', file);
      if (extraFiles) {
        Array.from(extraFiles).forEach((ef) => fd.append('extraFiles', ef));
      }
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

  const handleRequestCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      const res = await apiFetch<{ category: { name: string; status: string } }>(
        '/seller/categories',
        {
          method: 'POST',
          body: JSON.stringify({ name: newCategoryName.trim() }),
        }
      );
      setNewCategoryName('');
      setStatusMsg(
        res.category.status === 'APPROVED'
          ? `Category "${res.category.name}" added and approved!`
          : `Category "${res.category.name}" submitted for Platform Owner approval.`
      );
      loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Category request failed');
    }
  };

  const handleRunCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setStatusMsg('Enter a Product Title in the form to run the AI Seller Copilot.');
      return;
    }
    setCopilotLoading(true);
    setCopilotOutput('');
    try {
      const res = await apiFetch<{ provider: string; output: string }>('/ai/seller-workflow', {
        method: 'POST',
        body: JSON.stringify({
          workflow: copilotWorkflow,
          title: title.trim(),
          context: copilotContext.trim() || undefined,
          provider: aiProvider,
        }),
      });
      setCopilotOutput(`[${res.provider.toUpperCase()}]\n${res.output}`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'AI Copilot failed');
    } finally {
      setCopilotLoading(false);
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
        <div>
          <span className="rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-300">
            Seller Admin Panel
          </span>
          <h1 className="mt-2 text-2xl font-bold text-white">
            {sellerDash?.seller.storeName || `${user?.name || 'Creator'}'s Store`}
          </h1>
          <p className="text-sm text-slate-400">
            Manage your digital &amp; physical products, AI copywriting, sales, and UPI payouts
          </p>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3 text-sm text-indigo-200">
            {statusMsg}
          </div>
        )}

        {lowStock.length > 0 && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            <strong>Low Stock Alert:</strong>{' '}
            {lowStock.map((l) => `${l.title} (${l.stockQuantity} left)`).join(', ')}
          </div>
        )}

        {sellerDash && (
          <div className="mt-6 space-y-6">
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

            {sellerDash.recentSales.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <p className="text-xs font-semibold text-white">Recent Sales Revenue Chart</p>
                <div className="mt-3 flex h-24 items-end gap-2">
                  {sellerDash.recentSales.slice(0, 10).map((s) => {
                    const amt = Number(s.sellerEarning) || 0;
                    const pct = Math.min(100, Math.max(15, Math.round((amt / 2000) * 100)));
                    return (
                      <div key={s.id} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          title={`${s.product.title}: ₹${s.sellerEarning}`}
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-t bg-gradient-to-t from-indigo-600 to-violet-400"
                        />
                        <span className="text-[10px] text-slate-400">₹{amt}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5">
              <div>
                <p className="text-sm font-semibold text-white">
                  Seller Plan &amp; Physical Selling Access
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {sellerDash.seller.isPlatformOwner
                    ? 'Platform Owner: All plans, AI Studio & Physical selling unlocked (0% fee).'
                    : sellerDash.seller.physicalSubscriptionActive
                      ? `Active Plan: ${sellerDash.seller.physicalSubscriptionPlan} — valid until ${
                          sellerDash.seller.physicalSubscriptionEndsAt
                            ? new Date(
                                sellerDash.seller.physicalSubscriptionEndsAt
                              ).toLocaleDateString()
                            : 'Active'
                        }`
                      : 'Free Plan (20% fee, Digital only). Upgrade to ₹499, ₹699, ₹999, or ₹1,999 to unlock Physical products, AI Copilot, Bulk CSV & lower commissions.'}
                </p>
              </div>
              {!sellerDash.seller.isPlatformOwner && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSubscribePhysical('STARTER_499')}
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white hover:border-indigo-500"
                  >
                    ₹499 Starter
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubscribePhysical('GROWTH_699')}
                    className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    ₹699 Growth
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubscribePhysical('PRO_999')}
                    className="rounded-xl border border-indigo-500 px-3 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/10"
                  >
                    ₹999 Pro
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubscribePhysical('ENTERPRISE_1999')}
                    className="rounded-xl border border-amber-500/50 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/10"
                  >
                    ₹1,999 Enterprise
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">
                  Platform Admin WhatsApp Support
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {sellerDash?.platformAdminWhatsapp
                    ? `Platform Admin WhatsApp: +${sellerDash.platformAdminWhatsapp}`
                    : 'Platform Admin WhatsApp number has not been configured yet.'}
                </p>
              </div>
              {sellerDash?.platformAdminWhatsapp && (
                <a
                  href={`https://wa.me/${sellerDash.platformAdminWhatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  Chat Platform Admin
                </a>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">
                  Your Customer WhatsApp Helpline{' '}
                  {sellerDash?.seller.hasWhatsappHelpline && (
                    <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Active for Customers
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {sellerDash?.seller.isVerified || sellerDash?.seller.isPlatformOwner
                    ? 'Enter your WhatsApp number for customers. It stays hidden here and only redirects customers on your product pages.'
                    : 'Your seller account must be verified by the Platform Owner before adding a WhatsApp Helpline.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={whatsappHelpline}
                  onChange={(e) => setWhatsappHelpline(e.target.value)}
                  disabled={!sellerDash?.seller.isVerified && !sellerDash?.seller.isPlatformOwner}
                  placeholder="Enter WhatsApp number"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={!sellerDash?.seller.isVerified && !sellerDash?.seller.isPlatformOwner}
                  onClick={async () => {
                    try {
                      await apiFetch('/seller/whatsapp-helpline', {
                        method: 'PATCH',
                        body: JSON.stringify({ whatsappHelpline }),
                      });
                      setWhatsappHelpline('');
                      setStatusMsg('WhatsApp Helpline saved! Now active for customers on your product pages.');
                      loadData();
                    } catch (err) {
                      setStatusMsg(err instanceof Error ? err.message : 'Failed to update helpline');
                    }
                  }}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  Save Helpline
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          {/* Upload Product */}
          <form
            onSubmit={handleUploadProduct}
            className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">Add New Product</h2>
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
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
              >
                <option value="">Select Approved Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              type="url"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
              placeholder="Cover Image URL"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (!title.trim()) {
                    setStatusMsg('Enter a Product Title first to generate a cover image.');
                    return;
                  }
                  try {
                    const res = await apiFetch<{ imageUrl: string }>('/ai/generate-image', {
                      method: 'POST',
                      body: JSON.stringify({ prompt: `Modern digital product cover for ${title}` }),
                    });
                    if (res.imageUrl) setThumbnailUrl(res.imageUrl);
                    setStatusMsg('AI cover image generated!');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'AI image generation unavailable');
                  }
                }}
                className="rounded-lg bg-violet-600/20 px-2.5 py-1 text-[11px] font-semibold text-violet-300 hover:bg-violet-600/30"
              >
                ✨ AI Generate Cover
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await apiFetch<{ enhancedUrl: string }>('/ai/enhance-image', {
                      method: 'POST',
                      body: JSON.stringify({ imageUrl: thumbnailUrl }),
                    });
                    setThumbnailUrl(res.enhancedUrl);
                    setStatusMsg('Image enhanced!');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'AI enhance unavailable');
                  }
                }}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
              >
                ✨ AI Enhance
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await apiFetch<{ processedUrl: string }>('/ai/remove-background', {
                      method: 'POST',
                      body: JSON.stringify({ imageUrl: thumbnailUrl }),
                    });
                    setThumbnailUrl(res.processedUrl);
                    setStatusMsg('Background removed!');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Background removal unavailable');
                  }
                }}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
              >
                ✂️ Remove BG
              </button>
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
              <div className="space-y-2.5">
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
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Barcode / UPC"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={weightGrams}
                    onChange={(e) => setWeightGrams(e.target.value)}
                    placeholder="Weight (g)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={dimensions}
                    onChange={(e) => setDimensions(e.target.value)}
                    placeholder="LxWxH cm"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-[11px] text-slate-400">Primary Digital File</label>
                <input
                  required
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-300"
                />
                <label className="block text-[11px] text-slate-400">
                  Additional Files (up to 5 optional bonus files)
                </label>
                <input
                  type="file"
                  multiple
                  onChange={(e) => setExtraFiles(e.target.files)}
                  className="w-full text-xs text-slate-300"
                />
              </div>
            )}

            <button className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-500">
              Publish Product
            </button>
          </form>

          {/* Payouts & Recent Sales */}
          <div className="space-y-6">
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
            </form>

            <form
              onSubmit={handleRunCopilot}
              className="space-y-3 rounded-2xl border border-violet-500/30 bg-violet-950/15 p-6"
            >
              <h3 className="text-sm font-semibold text-white">✨ AI Seller Copilot (Workflows)</h3>
              <p className="text-xs text-slate-400">
                Uses Gemini or ChatGPT to help with pricing, SEO tags, marketing, and buyer replies.
              </p>
              <select
                value={copilotWorkflow}
                onChange={(e) =>
                  setCopilotWorkflow(
                    e.target.value as
                      | 'pricing_strategy'
                      | 'category_and_tags'
                      | 'launch_marketing'
                      | 'buyer_support_reply'
                      | 'sales_forecast'
                      | 'store_description'
                      | 'translate_listing'
                  )
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="pricing_strategy">Pricing &amp; Discount Strategy</option>
                <option value="category_and_tags">Category &amp; SEO Tags</option>
                <option value="launch_marketing">Launch Marketing Copy</option>
                <option value="buyer_support_reply">Draft Buyer Support Reply</option>
                <option value="sales_forecast">Sales &amp; Inventory Forecast</option>
                <option value="store_description">Store Bio &amp; Tagline</option>
                <option value="translate_listing">Translate Listing (Hindi &amp; Spanish)</option>
              </select>
              <textarea
                rows={2}
                value={copilotContext}
                onChange={(e) => setCopilotContext(e.target.value)}
                placeholder="Optional context (target audience, buyer question, or product details)..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <button
                disabled={copilotLoading}
                className="w-full rounded-lg bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {copilotLoading ? 'Generating...' : 'Run AI Workflow'}
              </button>
              {copilotOutput && (
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200">
                  {copilotOutput}
                </pre>
              )}
            </form>

            <form
              onSubmit={handleRequestCategory}
              className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
            >
              <h3 className="text-sm font-semibold text-white">Request New Category</h3>
              <p className="text-xs text-slate-400">
                New categories require Platform Owner approval before products can be added to them.
              </p>
              <div className="flex gap-2">
                <input
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g., AI Prompts & Workflows"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <button className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500">
                  Submit
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!couponCode.trim()) return;
                try {
                  await apiFetch('/coupons', {
                    method: 'POST',
                    body: JSON.stringify({
                      code: couponCode.trim().toUpperCase(),
                      discountPercent: Number(couponPercent),
                    }),
                  });
                  setStatusMsg(`Coupon ${couponCode.trim().toUpperCase()} created!`);
                  setCouponCode('');
                } catch (err) {
                  setStatusMsg(err instanceof Error ? err.message : 'Coupon failed');
                }
              }}
              className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
            >
              <h3 className="text-sm font-semibold text-white">Create Discount Coupon</h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="SAVE20"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white uppercase"
                />
                <input
                  required
                  type="number"
                  min={1}
                  max={90}
                  value={couponPercent}
                  onChange={(e) => setCouponPercent(e.target.value)}
                  placeholder="Discount %"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
              <button className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
                Create Coupon
              </button>
            </form>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Customize Storefront</h3>
                {sellerDash?.seller.slug && (
                  <a
                    href={`/store/${sellerDash.seller.slug}`}
                    className="text-xs text-indigo-400 hover:underline"
                  >
                    View Storefront ↗
                  </a>
                )}
              </div>
              <div className="mt-3 space-y-2">
                <input
                  value={storeBio}
                  onChange={(e) => setStoreBio(e.target.value)}
                  placeholder="Store Bio"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <input
                  value={storeLogoUrl}
                  onChange={(e) => setStoreLogoUrl(e.target.value)}
                  placeholder="Store Logo URL"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <input
                  value={storeBannerUrl}
                  onChange={(e) => setStoreBannerUrl(e.target.value)}
                  placeholder="Store Banner URL"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch('/seller/store-profile', {
                      method: 'PUT',
                      body: JSON.stringify({
                        bio: storeBio,
                        logoUrl: storeLogoUrl,
                        bannerUrl: storeBannerUrl,
                      }),
                    });
                    setStatusMsg('Storefront profile updated!');
                    loadData();
                  }}
                  className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white"
                >
                  Save Storefront
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-sm font-semibold text-white">Bulk CSV Product Upload</h3>
              <p className="mt-1 text-xs text-slate-400">
                Format: title,shortDescription,description,price,DIGITAL|PHYSICAL,stock
              </p>
              <textarea
                rows={3}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="React UI Kit,Clean Tailwind UI kit,50+ components for SaaS,799,DIGITAL,0"
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await apiFetch<{ count: number }>('/seller/products/bulk-csv', {
                      method: 'POST',
                      body: JSON.stringify({ csvText }),
                    });
                    setStatusMsg(`Bulk uploaded ${res.count} products!`);
                    setCsvText('');
                    loadData();
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Bulk CSV failed');
                  }
                }}
                className="mt-2 w-full rounded-lg bg-slate-800 py-2 text-xs font-semibold text-indigo-300 hover:bg-slate-700"
              >
                Import CSV Products
              </button>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-sm font-semibold text-white">Your Listed Products</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {myProducts.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span>
                      {p.title} ({p.productType || 'DIGITAL'})
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5">{p.status}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-sm font-semibold text-white">
                Warehouses ({warehouses.length})
              </h3>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <input
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  placeholder="Name"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  value={whCity}
                  onChange={(e) => setWhCity(e.target.value)}
                  placeholder="City"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  value={whAddress}
                  onChange={(e) => setWhAddress(e.target.value)}
                  placeholder="Address"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!whName || !whCity || !whAddress) return;
                  await apiFetch('/integrations/warehouses', {
                    method: 'POST',
                    body: JSON.stringify({ name: whName, city: whCity, address: whAddress }),
                  });
                  setWhName('');
                  setWhCity('');
                  setWhAddress('');
                  setStatusMsg('Warehouse added!');
                  loadData();
                }}
                className="mt-2 w-full rounded-lg bg-slate-800 py-1.5 text-xs font-semibold text-white"
              >
                + Add Warehouse
              </button>
              <ul className="mt-2 space-y-1 text-xs text-slate-400">
                {warehouses.map((w) => (
                  <li key={w.id}>
                    {w.name} — {w.city}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-sm font-semibold text-white">
                Your Customers ({customers.length})
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {customers.length === 0 ? (
                  <li className="text-slate-500">No paid customers yet.</li>
                ) : (
                  customers.map((c) => (
                    <li key={c.id} className="flex justify-between">
                      <span>{c.name}</span>
                      <span className="text-emerald-400">
                        {c.ordersCount} orders • ₹{c.totalSpent}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
