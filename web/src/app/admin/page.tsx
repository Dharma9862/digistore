'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken, Product } from '@/lib/api';

type AdminTab =
  | 'overview'
  | 'products'
  | 'payouts'
  | 'users'
  | 'orders'
  | 'marketing'
  | 'settings'
  | 'audit';

interface OverviewStats {
  totalUsers: number;
  totalSellers: number;
  totalProducts: number;
  pendingProducts: number;
  pendingPayouts: number;
  paidOrdersCount: number;
  grossRevenue: string;
  platformCommissionEarned: string;
}

interface AdminPayout {
  id: string;
  amount: string;
  status: string;
  payoutMethod: string;
  payoutDetails: Record<string, string>;
  transactionRef?: string | null;
  requestedAt: string;
  seller: { storeName: string; user: { name: string; email: string } };
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'SELLER' | 'ADMIN';
  isActive: boolean;
  createdAt: string;
  sellerProfile?: {
    id: string;
    storeName: string;
    isPlatformOwner: boolean;
    isVerified: boolean;
    commissionRate: string | null;
    availableBalance: string;
    totalEarned: string;
  } | null;
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  totalAmount: string;
  status: string;
  razorpayPaymentId?: string | null;
  createdAt: string;
  buyer: { name: string; email: string };
  items: Array<{
    id: string;
    platformCommission: string;
    product: { title: string };
    seller: { storeName: string };
  }>;
}

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'DRAFT';
  _count: { products: number };
}

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productFilter, setProductFilter] = useState<string>('ALL');
  const [productSearch, setProductSearch] = useState('');
  const [payouts, setPayouts] = useState<AdminPayout[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [supportEmail, setSupportEmail] = useState('support@digimarket.store');
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; action: string; targetType: string; targetId?: string; createdAt: string }>
  >([]);
  const [banners, setBanners] = useState<
    Array<{ id: string; title: string; imageUrl: string; linkUrl?: string | null }>
  >([]);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerImg, setBannerImg] = useState('');
  const [campaignSubj, setCampaignSubj] = useState('');
  const [campaignBody, setCampaignBody] = useState('');
  const [reports, setReports] = useState<
    Array<{ id: string; productId: string; reporterEmail: string; reason: string; status: string }>
  >([]);
  const [toast, setToast] = useState('');
  const [adminWhatsapp, setAdminWhatsapp] = useState('');
  const [txRefMap, setTxRefMap] = useState<Record<string, string>>({});

  const loadAdmin = async () => {
    try {
      const [ov, pr, py, us, or, ca, st, al, bn, rp] = await Promise.all([
        apiFetch<{ stats: OverviewStats }>('/admin/overview'),
        apiFetch<{ products: Product[] }>('/admin/products'),
        apiFetch<{ payouts: AdminPayout[] }>('/admin/payouts'),
        apiFetch<{ users: AdminUser[] }>('/admin/users'),
        apiFetch<{ orders: AdminOrder[] }>('/admin/orders'),
        apiFetch<{ categories: AdminCategory[] }>('/admin/categories'),
        apiFetch<{ settings: Record<string, string> }>('/admin/settings'),
        apiFetch<{
          logs: Array<{
            id: string;
            action: string;
            targetType: string;
            targetId?: string;
            createdAt: string;
          }>;
        }>('/admin/audit-logs'),
        apiFetch<{
          banners: Array<{ id: string; title: string; imageUrl: string; linkUrl?: string | null }>;
        }>('/integrations/banners'),
        apiFetch<{
          reports: Array<{
            id: string;
            productId: string;
            reporterEmail: string;
            reason: string;
            status: string;
          }>;
        }>('/admin/copyright-reports'),
      ]);
      setStats(ov.stats);
      setProducts(pr.products);
      setPayouts(py.payouts);
      setUsers(us.users);
      setOrders(or.orders);
      setCategories(ca.categories);
      setAnnouncement(st.settings.announcementBanner || '');
      setSupportEmail(st.settings.supportEmail || 'support@digimarket.store');
      setAuditLogs(al.logs);
      setBanners(bn.banners);
      setReports(rp.reports);
    } catch {
      router.push('/dashboard');
    }
  };

  useEffect(() => {
    if (!getToken()) {
      router.push('/login');
      return;
    }
    const t = setTimeout(() => {
      void loadAdmin();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const updateProduct = async (
    id: string,
    payload: { status?: 'APPROVED' | 'REJECTED'; isFeatured?: boolean }
  ) => {
    await apiFetch(`/admin/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    notify('Product updated');
    loadAdmin();
  };

  const processPayout = async (id: string, status: 'COMPLETED' | 'REJECTED') => {
    const transactionRef =
      status === 'COMPLETED' ? txRefMap[id]?.trim() || `TXN-MANUAL` : undefined;
    await apiFetch(`/admin/payouts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, transactionRef }),
    });
    notify(`Payout marked ${status.toLowerCase()}`);
    loadAdmin();
  };

  const toggleUserActive = async (u: AdminUser) => {
    await apiFetch(`/admin/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    notify(`${u.name} ${u.isActive ? 'suspended' : 'activated'}`);
    loadAdmin();
  };

  const toggleSellerVerified = async (sellerId: string, current: boolean) => {
    await apiFetch(`/admin/sellers/${sellerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isVerified: !current }),
    });
    notify('Seller verification updated');
    loadAdmin();
  };

  const updateSellerCommission = async (sellerId: string) => {
    const val = prompt('Enter custom commission % (0-90), or leave blank for platform default:');
    if (val === null) return;
    const rate = val.trim() === '' ? null : Number(val);
    await apiFetch(`/admin/sellers/${sellerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ commissionRate: rate }),
    });
    notify('Commission rate updated');
    loadAdmin();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    await apiFetch('/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCategory.trim() }),
    });
    setNewCategory('');
    notify('Category created');
    loadAdmin();
  };

  const handleDeleteCategory = async (id: string) => {
    await apiFetch(`/admin/categories/${id}`, { method: 'DELETE' });
    notify('Category removed');
    loadAdmin();
  };

  const handleCategoryStatus = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    await apiFetch(`/admin/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    notify(`Category ${status.toLowerCase()}`);
    loadAdmin();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        announcementBanner: announcement,
        supportEmail,
      }),
    });
    notify('Platform settings saved');
  };

  const filteredProducts = products.filter((p) => {
    const matchesStatus = productFilter === 'ALL' || p.status === productFilter;
    const matchesQuery =
      !productSearch.trim() ||
      p.title.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.seller.storeName.toLowerCase().includes(productSearch.toLowerCase());
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">

      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:flex-row lg:px-8">
        {/* Responsive Sidebar / Horizontal Mobile Tabs */}
        <aside className="w-full shrink-0 lg:w-60">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4">
            <p className="hidden px-3 text-xs font-semibold uppercase tracking-wider text-slate-400 lg:block">
              Owner Admin Console
            </p>
            <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:mt-3 lg:flex-col lg:space-y-1 lg:overflow-visible lg:pb-0">
              {(
                [
                  ['overview', 'Overview & KPIs'],
                  ['products', `Products (${stats?.pendingProducts ?? 0})`],
                  ['payouts', `Payouts (${stats?.pendingPayouts ?? 0})`],
                  ['users', 'Users & Creators'],
                  ['orders', 'Orders & Fraud AI'],
                  ['marketing', 'Banners & Email'],
                  ['settings', 'Categories & Settings'],
                  ['audit', `Audit & Reports (${reports.length})`],
                ] as Array<[AdminTab, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs font-semibold transition lg:w-full ${
                    tab === key
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">Platform Owner Admin Panel</h1>
              <p className="text-xs text-slate-400">
                Full control over marketplace catalog, creator commissions, orders, and payouts
              </p>
            </div>
            {toast && (
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-semibold text-emerald-300">
                {toast}
              </span>
            )}
          </div>

          {tab === 'overview' && stats && (
            <div className="mt-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Gross Revenue', `₹${stats.grossRevenue}`, 'text-white'],
                  ['Commission Earned', `₹${stats.platformCommissionEarned}`, 'text-emerald-400'],
                  ['Paid Orders', String(stats.paidOrdersCount), 'text-indigo-400'],
                  ['Users / Creators', `${stats.totalUsers} / ${stats.totalSellers}`, 'text-white'],
                  ['Pending Moderation', String(stats.pendingProducts), 'text-amber-400'],
                  ['Pending Payouts', String(stats.pendingPayouts), 'text-fuchsia-400'],
                ].map(([label, val, color]) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
                  >
                    <p className="text-xs text-slate-400">{label}</p>
                    <p className={`mt-2 text-2xl font-bold ${color}`}>{val}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-sm font-semibold text-white">Recent Orders</h2>
                <div className="mt-4 space-y-2.5">
                  {orders.slice(0, 5).map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-white">{o.orderNumber}</span>
                        <span className="ml-2 text-slate-400">by {o.buyer.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-emerald-400">₹{o.totalAmount}</span>
                        <span className="rounded bg-slate-800 px-2 py-0.5">{o.status}</span>
                      </div>
                    </div>
                  ))}
                  {orders.length === 0 && (
                    <p className="text-xs text-slate-500">No orders recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'products' && (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((s) => (
                    <button
                      key={s}
                      onClick={() => setProductFilter(s)}
                      className={`rounded-full px-3.5 py-1 text-xs font-semibold ${
                        productFilter === s
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-800 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Filter by product or store..."
                  className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-3">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-white">{p.title}</p>
                        {p.isFeatured && (
                          <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                            Featured
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {p.seller.storeName} • ₹{p.price} • {p.downloadsCount} downloads •{' '}
                        <span className="font-semibold text-slate-200">{p.status}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => updateProduct(p.id, { isFeatured: !p.isFeatured })}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500"
                      >
                        {p.isFeatured ? 'Unfeature' : '★ Feature'}
                      </button>
                      <button
                        onClick={() => updateProduct(p.id, { status: 'APPROVED' })}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => updateProduct(p.id, { status: 'REJECTED' })}
                        className="rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'payouts' && (
            <div className="mt-6 space-y-3">
              {payouts.length === 0 ? (
                <p className="text-sm text-slate-400">No creator payout requests yet.</p>
              ) : (
                payouts.map((py) => (
                  <div
                    key={py.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {py.seller.storeName} — ₹{py.amount}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {py.payoutMethod}: {JSON.stringify(py.payoutDetails)} •{' '}
                        <span className="font-semibold text-slate-200">{py.status}</span>
                        {py.transactionRef && ` • Ref: ${py.transactionRef}`}
                      </p>
                    </div>
                    {py.status === 'REQUESTED' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={txRefMap[py.id] || ''}
                          onChange={(e) =>
                            setTxRefMap((prev) => ({ ...prev, [py.id]: e.target.value }))
                          }
                          placeholder="UPI / Bank Ref ID"
                          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                        />
                        <button
                          onClick={() => processPayout(py.id, 'COMPLETED')}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Mark Paid
                        </button>
                        <button
                          onClick={() => processPayout(py.id, 'REJECTED')}
                          className="rounded-lg bg-red-600/80 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            <div className="mt-6 space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {u.name}{' '}
                      <span className="ml-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] text-indigo-300">
                        {u.role}
                      </span>
                      {!u.isActive && (
                        <span className="ml-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">
                          Suspended
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{u.email}</p>
                    {u.sellerProfile && (
                      <p className="mt-1 text-xs text-emerald-300">
                        Store: {u.sellerProfile.storeName} • Earned: ₹{u.sellerProfile.totalEarned}{' '}
                        • Commission:{' '}
                        {u.sellerProfile.commissionRate !== null
                          ? `${u.sellerProfile.commissionRate}%`
                          : 'Default'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {u.sellerProfile && (
                      <>
                        <button
                          onClick={() =>
                            toggleSellerVerified(
                              u.sellerProfile!.id,
                              u.sellerProfile!.isVerified
                            )
                          }
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
                        >
                          {u.sellerProfile.isVerified ? '✓ Verified' : 'Verify Store'}
                        </button>
                        <button
                          onClick={() => updateSellerCommission(u.sellerProfile!.id)}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
                        >
                          Set Commission %
                        </button>
                      </>
                    )}
                    {u.role !== 'ADMIN' && (
                      <button
                        onClick={() => toggleUserActive(u)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${
                          u.isActive ? 'bg-red-600/80' : 'bg-emerald-600'
                        }`}
                      >
                        {u.isActive ? 'Suspend' : 'Activate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'orders' && (
            <div className="mt-6 space-y-3">
              {orders.length === 0 ? (
                <p className="text-sm text-slate-400">No orders yet.</p>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-xs"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-mono font-semibold text-white">{o.orderNumber}</span>
                      <span className="text-slate-400">
                        Razorpay ID: {o.razorpayPaymentId || 'N/A'}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-400">
                      Buyer: {o.buyer.name} ({o.buyer.email}) • Total:{' '}
                      <strong className="text-white">₹{o.totalAmount}</strong> • Status: {o.status}
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiFetch<{ analysis: string }>('/ai/fraud-check', {
                          method: 'POST',
                          body: JSON.stringify({
                            orderNumber: o.orderNumber,
                            totalAmount: String(o.totalAmount),
                            paymentMethod: 'RAZORPAY',
                            buyerEmail: o.buyer.email,
                          }),
                        });
                        alert(`AI Fraud Check (${o.orderNumber}):\n${res.analysis}`);
                      }}
                      className="mt-2 rounded bg-violet-600/20 px-2.5 py-1 text-[11px] font-semibold text-violet-300 hover:bg-violet-600/30"
                    >
                      ✨ AI Fraud Check
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-base font-semibold text-white">Marketplace Categories</h2>
                <form onSubmit={handleCreateCategory} className="mt-4 flex gap-2">
                  <input
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="New category name"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                  <button className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                    Add
                  </button>
                </form>
                <ul className="mt-4 space-y-2 text-xs">
                  {categories.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                    >
                      <span>
                        {c.name} ({c._count.products} products) •{' '}
                        <strong
                          className={
                            c.status === 'PENDING'
                              ? 'text-amber-400'
                              : c.status === 'APPROVED'
                                ? 'text-emerald-400'
                                : 'text-red-400'
                          }
                        >
                          {c.status}
                        </strong>
                      </span>
                      <div className="flex gap-2">
                        {c.status !== 'APPROVED' && (
                          <button
                            onClick={() => handleCategoryStatus(c.id, 'APPROVED')}
                            className="text-emerald-400 hover:text-emerald-300"
                          >
                            Approve
                          </button>
                        )}
                        {c.status === 'PENDING' && (
                          <button
                            onClick={() => handleCategoryStatus(c.id, 'REJECTED')}
                            className="text-amber-400 hover:text-amber-300"
                          >
                            Reject
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteCategory(c.id)}
                          className="text-red-400 hover:text-red-300"
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <form
                onSubmit={handleSaveSettings}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
              >
                <h2 className="text-base font-semibold text-white">Platform Settings</h2>
                <div>
                  <label className="block text-xs text-slate-400">Announcement Banner</label>
                  <input
                    value={announcement}
                    onChange={(e) => setAnnouncement(e.target.value)}
                    placeholder="e.g., Launch Sale: 20% off DigiMarket Originals"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400">Support Email</label>
                  <input
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400">
                    Platform Admin WhatsApp Number (Shown to Sellers)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      value={adminWhatsapp}
                      onChange={(e) => setAdminWhatsapp(e.target.value)}
                      placeholder="e.g. 919876543210"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch('/seller/whatsapp-helpline', {
                            method: 'PATCH',
                            body: JSON.stringify({ whatsappHelpline: adminWhatsapp }),
                          });
                          notify('Platform Admin WhatsApp updated!');
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Failed to update WhatsApp');
                        }
                      }}
                      className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      Save WhatsApp
                    </button>
                  </div>
                </div>
                <button className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white">
                  Save Settings
                </button>
                <div className="space-y-2 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch<{ remindersSent: number }>(
                        '/integrations/marketing/abandoned-cart-reminders',
                        { method: 'POST' }
                      );
                      notify(`Sent ${res.remindersSent} abandoned cart reminder(s)`);
                    }}
                    className="w-full rounded-xl border border-indigo-500/40 bg-indigo-600/20 py-2.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/30"
                  >
                    Send Abandoned Cart Reminders
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch<{ fileName: string }>('/admin/run-backup', {
                        method: 'POST',
                      });
                      notify(`Backup created: ${res.fileName}`);
                    }}
                    className="w-full rounded-xl border border-emerald-500/40 bg-emerald-600/20 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30"
                  >
                    Run Data Backup Snapshot
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'marketing' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-base font-semibold text-white">Homepage Promotional Banners</h2>
                <input
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="Banner Title"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <input
                  value={bannerImg}
                  onChange={(e) => setBannerImg(e.target.value)}
                  placeholder="Banner Image URL"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!bannerTitle || !bannerImg) return;
                    await apiFetch('/integrations/banners', {
                      method: 'POST',
                      body: JSON.stringify({ title: bannerTitle, imageUrl: bannerImg }),
                    });
                    setBannerTitle('');
                    setBannerImg('');
                    notify('Banner published!');
                    loadAdmin();
                  }}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white"
                >
                  Publish Banner
                </button>
                <div className="space-y-2 pt-2">
                  {banners.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                    >
                      <span className="truncate">{b.title}</span>
                      <button
                        onClick={async () => {
                          await apiFetch(`/integrations/banners/${b.id}`, { method: 'DELETE' });
                          loadAdmin();
                        }}
                        className="text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-base font-semibold text-white">Broadcast Email Campaign</h2>
                <input
                  value={campaignSubj}
                  onChange={(e) => setCampaignSubj(e.target.value)}
                  placeholder="Email Subject"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <textarea
                  rows={4}
                  value={campaignBody}
                  onChange={(e) => setCampaignBody(e.target.value)}
                  placeholder="Campaign announcement text..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!campaignSubj || !campaignBody) return;
                    const res = await apiFetch<{ recipientsCount: number }>(
                      '/integrations/marketing/email-campaign',
                      {
                        method: 'POST',
                        body: JSON.stringify({ subject: campaignSubj, body: campaignBody }),
                      }
                    );
                    setCampaignSubj('');
                    setCampaignBody('');
                    notify(`Email campaign queued for ${res.recipientsCount} users`);
                  }}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white"
                >
                  Send Email Campaign
                </button>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="mt-6 space-y-6">
              {reports.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-red-500/30 bg-red-950/10 p-5">
                  <h2 className="text-sm font-semibold text-red-300">
                    Copyright / DMCA Reports ({reports.length})
                  </h2>
                  {reports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
                    >
                      <p className="font-semibold text-white">
                        Product {r.productId} • Reported by {r.reporterEmail}
                      </p>
                      <p className="mt-1 text-slate-400">{r.reason}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2.5">
                {auditLogs.length === 0 ? (
                  <p className="text-sm text-slate-400">No audit logs recorded yet.</p>
                ) : (
                  auditLogs.map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-wrap justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs"
                    >
                      <span className="font-semibold text-white">
                        {l.action} • {l.targetType} ({l.targetId || 'N/A'})
                      </span>
                      <span className="text-slate-400">
                        {new Date(l.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
