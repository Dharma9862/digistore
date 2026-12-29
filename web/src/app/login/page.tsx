'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch, setAuthTokens, setCachedUser, User } from '@/lib/api';

type SellerPlanKey = 'FREE' | 'STARTER_499' | 'GROWTH_699' | 'PRO_999' | 'ENTERPRISE_1999';

const SELLER_SIGNUP_PLANS: Array<{
  key: SellerPlanKey;
  label: string;
  monthly: string;
  yearly: string;
  commission: string;
}> = [
  { key: 'FREE', label: 'Digital Free', monthly: 'Free', yearly: 'Free', commission: '20% fee • Digital only' },
  { key: 'STARTER_499', label: 'Starter Physical', monthly: '₹499/mo', yearly: '₹4,999/yr', commission: '15% fee' },
  { key: 'GROWTH_699', label: 'Growth Seller', monthly: '₹699/mo', yearly: '₹6,999/yr', commission: '12% fee' },
  { key: 'PRO_999', label: 'Pro Brand', monthly: '₹999/mo', yearly: '₹9,999/yr', commission: '8% fee' },
  { key: 'ENTERPRISE_1999', label: 'Enterprise', monthly: '₹1,999/mo', yearly: '₹19,999/yr', commission: '5% fee' },
];

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const [isRegister, setIsRegister] = useState(searchParams.get('mode') === 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [becomeSeller, setBecomeSeller] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [sellerPlan, setSellerPlan] = useState<SellerPlanKey>('FREE');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

  const handleGoogleCredential = async (credential: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        user: { role: string };
      }>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          idToken: credential,
          becomeSeller,
          storeName: becomeSeller && storeName.trim() ? storeName.trim() : undefined,
        }),
      });
      setAuthTokens(res.accessToken, res.refreshToken);
      router.push(res.user.role === 'ADMIN' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!googleClientId || !window.google?.accounts?.id || !googleBtnRef.current) return;
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: (response) => {
        if (response.credential) {
          handleGoogleCredential(response.credential);
        }
      },
    });
    window.google.accounts.id.renderButton(googleBtnRef.current, {
      theme: 'filled_black',
      size: 'large',
      width: 360,
      text: 'continue_with',
      shape: 'pill',
    });
  }, [googleClientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const payload = isRegister
        ? {
            name,
            email,
            password,
            becomeSeller,
            storeName: becomeSeller ? storeName : undefined,
            plan: becomeSeller ? sellerPlan : undefined,
            billingCycle: becomeSeller ? billingCycle : undefined,
          }
        : { email, password };

      const res = await apiFetch<{
        requiresPayment?: boolean;
        subscription?: { id: string };
        razorpay?: { keyId: string; orderId: string; amount: number; currency: string };
        accessToken?: string;
        refreshToken?: string;
        user?: User;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.requiresPayment && res.subscription && res.razorpay) {
        const subId = res.subscription.id;
        const rzpInfo = res.razorpay;

        const completeActivation = async (
          razorpayOrderId: string,
          razorpayPaymentId: string,
          razorpaySignature: string
        ) => {
          const verified = await apiFetch<{
            accessToken: string;
            refreshToken: string;
            user: User;
          }>('/auth/seller-signup/verify', {
            method: 'POST',
            body: JSON.stringify({
              subscriptionId: subId,
              razorpayOrderId,
              razorpayPaymentId,
              razorpaySignature,
            }),
          });
          setAuthTokens(verified.accessToken, verified.refreshToken);
          setCachedUser(verified.user);
          router.push('/seller?subscription=active');
        };

        if (!window.Razorpay || !rzpInfo.keyId) {
          await completeActivation(rzpInfo.orderId, `sub_pay_${subId}`, 'dev_sig');
          return;
        }

        const rzp = new window.Razorpay({
          key: rzpInfo.keyId,
          amount: rzpInfo.amount,
          currency: rzpInfo.currency,
          name: 'DigiMarket',
          description: `Seller Plan Activation (${sellerPlan})`,
          order_id: rzpInfo.orderId,
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await completeActivation(
                response.razorpay_order_id,
                response.razorpay_payment_id,
                response.razorpay_signature
              );
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Payment verification failed');
            } finally {
              setLoading(false);
            }
          },
          modal: {
            ondismiss: () => {
              setError(
                'Payment not completed. Your seller credentials remain inactive until plan payment is completed.'
              );
              setLoading(false);
            },
          },
          theme: { color: '#6366f1' },
        });
        rzp.open();
        return;
      }

      if (res.accessToken && res.refreshToken && res.user) {
        setAuthTokens(res.accessToken, res.refreshToken);
        setCachedUser(res.user);
        router.push(
          res.user.role === 'ADMIN'
            ? '/admin'
            : res.user.role === 'SELLER'
              ? '/seller'
              : '/dashboard'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">

      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-20">
        {/* Left Attractive Brand Showcase */}
        <div className="hidden lg:block">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300">
            DigiMarket Creator &amp; Buyer Portal
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-white">
            One Account for{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              Buying &amp; Selling
            </span>{' '}
            Digital Goods
          </h1>
          <p className="mt-4 text-base text-slate-400">
            Access your purchased templates, license keys, and creator payout dashboard across web
            and our Android app.
          </p>

          <div className="mt-8 space-y-4">
            {[
              {
                title: 'Instant Signed Downloads',
                desc: 'Download purchased files anytime from your library with auto-issued license keys.',
              },
              {
                title: 'Creator Studio + AI Copywriter',
                desc: 'Upload digital products and generate listing copy with Gemini or ChatGPT.',
              },
              {
                title: 'Razorpay Checkout & UPI Payouts',
                desc: 'Seamless buyer checkout and transparent creator earnings ledger.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-800/80 bg-slate-900/50 p-4"
              >
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-1 text-xs text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl shadow-indigo-950/30 backdrop-blur">
          <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => {
                setIsRegister(false);
                setError('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                !isRegister ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister(true);
                setError('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                isRegister ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="mt-6 text-2xl font-bold text-white">
            {isRegister ? 'Create your account' : 'Welcome back'}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {isRegister
              ? 'Start downloading or selling digital products in minutes.'
              : 'Sign in to access your library, store, or admin panel.'}
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-medium text-slate-300">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                  placeholder="Enter your full name"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                placeholder="name@domain.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">Password</label>
              <div className="relative mt-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-16 text-sm text-white outline-none focus:border-indigo-500"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-white"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {isRegister && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-200">
                  <input
                    type="checkbox"
                    checked={becomeSeller}
                    onChange={(e) => setBecomeSeller(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-600"
                  />
                  Register as a Creator / Seller too
                </label>
                {becomeSeller && (
                  <div className="mt-3 space-y-3">
                    <input
                      required
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder="Your Store Name (e.g., PixelCraft)"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-indigo-300">
                        Choose Your Seller Plan
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setBillingCycle('MONTHLY')}
                          className={`rounded px-2 py-0.5 font-semibold ${
                            billingCycle === 'MONTHLY'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          Monthly
                        </button>
                        <button
                          type="button"
                          onClick={() => setBillingCycle('YEARLY')}
                          className={`rounded px-2 py-0.5 font-semibold ${
                            billingCycle === 'YEARLY'
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          Yearly
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {SELLER_SIGNUP_PLANS.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setSellerPlan(p.key)}
                          className={`rounded-xl border p-2.5 text-left transition ${
                            sellerPlan === p.key
                              ? 'border-indigo-500 bg-indigo-950/60 ring-1 ring-indigo-500/50'
                              : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                          }`}
                        >
                          <p className="text-xs font-bold text-white">{p.label}</p>
                          <p className="text-[11px] font-semibold text-indigo-300">
                            {billingCycle === 'YEARLY' ? p.yearly : p.monthly}
                          </p>
                          <p className="text-[10px] text-slate-400">{p.commission}</p>
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-amber-300/90">
                      {sellerPlan === 'FREE'
                        ? 'Digital selling is free (20% commission per sale). Upgrade anytime for physical products & lower fees.'
                        : 'Your seller credentials activate automatically only after plan payment is completed.'}
                    </p>
                  </div>
                )}
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-600"
              />
              <span>
                I agree to the{' '}
                <Link href="/legal/terms" className="text-indigo-400 underline hover:text-indigo-300">
                  Terms &amp; Conditions
                </Link>{' '}
                and{' '}
                <Link
                  href="/legal/privacy-policy"
                  className="text-indigo-400 underline hover:text-indigo-300"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
            >
              {loading
                ? 'Please wait...'
                : isRegister
                  ? becomeSeller
                    ? sellerPlan === 'FREE'
                      ? 'Create Free Seller Account'
                      : 'Pay & Activate Seller Account'
                    : 'Create Buyer Account'
                  : 'Sign In'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
            <span className="h-px flex-1 bg-slate-800" />
            <span>or continue with Google</span>
            <span className="h-px flex-1 bg-slate-800" />
          </div>

          {/* Google OAuth Button (Below Email & Password) */}
          <div>
            {googleClientId ? (
              <div ref={googleBtnRef} className="flex justify-center" />
            ) : (
              <button
                type="button"
                onClick={() =>
                  setError(
                    'Google Sign-In is currently unavailable. Please sign in with email and password.'
                  )
                }
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-700 bg-slate-950 py-3 text-sm font-medium text-white transition hover:border-slate-500 hover:bg-slate-800/80"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 10.7 0 12.3s.6 3.3 1.6 5.3l3.7-2.8z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23.5c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.9 7.4 23.5 12 23.5z"
                  />
                </svg>
                Continue with Google
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
