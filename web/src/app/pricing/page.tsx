'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Footer from '@/components/Footer';
import { apiFetch, getRefreshToken, getToken, setAuthTokens, setCachedUser, User } from '@/lib/api';
import { useCurrency } from '@/lib/useCurrency';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type PlanKey = 'FREE' | 'STARTER_499' | 'GROWTH_699' | 'PRO_999' | 'ENTERPRISE_1999';

interface PlanItem {
  planKey: PlanKey;
  name: string;
  badge: string;
  priceInr: number;
  period: string;
  description: string;
  features: string[];
  cta: string;
  highlighted: boolean;
}

export default function PricingPage() {
  const router = useRouter();
  const [yearly, setYearly] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanKey>('GROWTH_699');
  const [activePlan, setActivePlan] = useState<PlanKey | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { formatPrice } = useCurrency();

  const plans: PlanItem[] = [
    {
      planKey: 'FREE',
      name: 'Digital Free',
      badge: 'Free Forever',
      priceInr: 0,
      period: 'forever',
      description: 'Sell digital downloads, templates, and eBooks with zero upfront cost.',
      features: [
        'Unlimited digital products',
        'Auto license keys & signed URLs',
        'Basic AI listing copywriter',
        '20% platform commission',
      ],
      cta: 'Start Free',
      highlighted: false,
    },
    {
      planKey: 'STARTER_499',
      name: 'Starter Physical',
      badge: '₹499 Plan',
      priceInr: yearly ? 4999 : 499,
      period: yearly ? 'year' : 'month',
      description: 'Unlock physical product selling with inventory, variants, and COD.',
      features: [
        'Digital + Physical products',
        'Size / Color / SKU variations',
        'Low-stock alerts & COD',
        '15% platform commission',
      ],
      cta: 'Choose ₹499 Plan',
      highlighted: false,
    },
    {
      planKey: 'GROWTH_699',
      name: 'Growth Seller',
      badge: 'Most Popular',
      priceInr: yearly ? 6999 : 699,
      period: yearly ? 'year' : 'month',
      description: 'Scale your store with lower commission, Bulk CSV, and full AI Copilot.',
      features: [
        'Unlimited Digital & Physical items',
        'Full 7-workflow AI Seller Copilot',
        'Bulk CSV upload & Warehouses',
        'Lower 12% platform commission',
      ],
      cta: 'Choose ₹699 Plan',
      highlighted: true,
    },
    {
      planKey: 'PRO_999',
      name: 'Pro Brand',
      badge: 'Best Value',
      priceInr: yearly ? 9999 : 999,
      period: yearly ? 'year' : 'month',
      description: 'Built for established brands wanting AI Image Studio and priority payouts.',
      features: [
        'Everything in Growth Seller',
        'AI Cover Generator & BG Removal',
        'Sponsored storefront boost',
        'Reduced 8% platform commission',
      ],
      cta: 'Choose ₹999 Plan',
      highlighted: false,
    },
    {
      planKey: 'ENTERPRISE_1999',
      name: 'Enterprise',
      badge: 'High Volume',
      priceInr: yearly ? 19999 : 1999,
      period: yearly ? 'year' : 'month',
      description: 'Lowest fees and dedicated support for high-volume multi-warehouse sellers.',
      features: [
        'Everything in Pro Brand',
        'Custom API & Shiprocket webhooks',
        'Priority GST & payout settlement',
        'Lowest 5% platform commission',
      ],
      cta: 'Choose ₹1,999 Plan',
      highlighted: false,
    },
  ];

  const handleSelectPlan = async (plan: PlanItem) => {
    setError('');
    setMessage('');

    if (!getToken()) {
      router.push('/login?mode=register');
      return;
    }

    if (plan.planKey === 'FREE') {
      router.push('/seller');
      return;
    }

    setActivePlan(plan.planKey);
    try {
      const meRes = await apiFetch<{ user: User }>('/auth/me');
      if (!meRes.user.sellerProfile) {
        const becomeRes = await apiFetch<{ accessToken: string }>('/auth/become-seller', {
          method: 'POST',
          body: JSON.stringify({
            storeName: `${meRes.user.name}'s Store`,
          }),
        });
        const refreshToken = getRefreshToken() || '';
        if (becomeRes.accessToken) {
          setAuthTokens(becomeRes.accessToken, refreshToken);
        }
      }

      const orderRes = await apiFetch<{
        subscription: { id: string };
        razorpay: { keyId: string; orderId: string; amount: number; currency: string };
      }>('/seller/subscription/create-order', {
        method: 'POST',
        body: JSON.stringify({
          plan: plan.planKey,
          billingCycle: yearly ? 'YEARLY' : 'MONTHLY',
        }),
      });

      const verifyAndFinish = async (
        razorpayOrderId: string,
        razorpayPaymentId: string,
        razorpaySignature: string
      ) => {
        await apiFetch('/seller/subscription/verify', {
          method: 'POST',
          body: JSON.stringify({
            subscriptionId: orderRes.subscription.id,
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
          }),
        });
        const updatedMe = await apiFetch<{ user: User }>('/auth/me');
        setCachedUser(updatedMe.user);
        setMessage(`${plan.name} activated! Redirecting to Seller Studio...`);
        router.push('/seller?subscription=active');
      };

      if (!window.Razorpay || !orderRes.razorpay.keyId) {
        await verifyAndFinish(
          orderRes.razorpay.orderId,
          `sub_pay_${orderRes.subscription.id}`,
          'dev_sig'
        );
        return;
      }

      const rzp = new window.Razorpay({
        key: orderRes.razorpay.keyId,
        amount: orderRes.razorpay.amount,
        currency: orderRes.razorpay.currency,
        name: 'DigiMarket',
        description: `${plan.name} Subscription`,
        order_id: orderRes.razorpay.orderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyAndFinish(
              response.razorpay_order_id,
              response.razorpay_payment_id,
              response.razorpay_signature
            );
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Subscription verification failed');
          } finally {
            setActivePlan(null);
          }
        },
        modal: {
          ondismiss: () => setActivePlan(null),
        },
        theme: { color: '#6366f1' },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to activate plan');
      setActivePlan(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-flex rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Flexible Marketplace Plans
          </span>
          <h1 className="mt-4 text-3xl font-extrabold text-white sm:text-5xl">
            Plans That Grow With Your Store
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
            Start free with digital products, or pick ₹499, ₹699, ₹999, or ₹1,999 plans to unlock
            physical selling, AI tools, and lower commissions.
          </p>

          <div className="mt-8 inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setYearly(false)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                !yearly ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setYearly(true)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                yearly ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Yearly Billing (2 Months Free)
            </button>
          </div>
        </div>

        {message && (
          <div className="mx-auto mt-6 max-w-xl rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-center text-sm text-emerald-300">
            {message}
          </div>
        )}
        {error && (
          <div className="mx-auto mt-6 max-w-xl rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-center text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {plans.map((plan) => {
            const isSelected = selectedPlan === plan.planKey;
            return (
              <div
                key={plan.name}
                onClick={() => setSelectedPlan(plan.planKey)}
                className={`flex cursor-pointer flex-col justify-between rounded-3xl border p-6 transition-all duration-200 hover:-translate-y-1 hover:border-indigo-400/80 hover:shadow-xl hover:shadow-indigo-950/40 ${
                  isSelected
                    ? 'border-indigo-500 bg-gradient-to-b from-indigo-950/50 to-slate-900 ring-2 ring-indigo-500/40 shadow-2xl shadow-indigo-950/50'
                    : 'border-slate-800 bg-slate-900/60'
                }`}
              >
                <div>
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {plan.badge}
                  </span>
                  <h2 className="mt-3 text-base font-bold text-white">{plan.name}</h2>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-white">
                      {plan.priceInr === 0 ? 'Free' : formatPrice(plan.priceInr)}
                    </span>
                    {plan.priceInr > 0 && (
                      <span className="text-xs text-slate-400">/ {plan.period}</span>
                    )}
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{plan.description}</p>

                  <ul className="mt-5 space-y-2 border-t border-slate-800 pt-4 text-xs text-slate-300">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <span className="text-emerald-400">✓</span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlan(plan.planKey);
                    handleSelectPlan(plan);
                  }}
                  disabled={activePlan === plan.planKey}
                  className={`mt-6 block w-full rounded-xl py-2.5 text-center text-xs font-semibold transition disabled:opacity-60 ${
                    isSelected
                      ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                      : 'border border-slate-700 bg-slate-950 text-white hover:border-indigo-500'
                  }`}
                >
                  {activePlan === plan.planKey ? 'Activating...' : plan.cta}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}
