'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  apiFetch,
  broadcastSync,
  clearAuthTokens,
  getCachedUser,
  getToken,
  setCachedUser,
  subscribeSync,
  User,
} from '@/lib/api';

export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(false);
  const [currency, setCurrency] = useState('INR');
  const [menuOpen, setMenuOpen] = useState(false);

  const navItemClass = (href: string, activeColor = 'bg-indigo-500/20 text-white ring-1 ring-indigo-500/50 shadow-sm shadow-indigo-500/20') =>
    `rounded-lg px-2.5 py-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-500/15 hover:text-white active:scale-95 active:ring-2 active:ring-indigo-400/60 ${
      pathname === href || (href !== '/' && pathname.startsWith(href))
        ? activeColor
        : 'text-slate-300'
    }`;

  useEffect(() => {
    const savedCurr = localStorage.getItem('dm_currency');
    const token = getToken();
    const cached = token ? getCachedUser() : null;

    Promise.resolve().then(() => {
      if (savedCurr) setCurrency(savedCurr);
      if (cached) setUser(cached);
      else if (token) setAuthChecking(true);
    });

    if (!token) {
      return subscribeSync((topic) => {
        if (topic === 'auth') {
          const nextToken = getToken();
          setUser(nextToken ? getCachedUser() : null);
        }
      });
    }
    apiFetch<{ user: User }>('/auth/me')
      .then((res) => {
        setUser(res.user);
        setCachedUser(res.user);
      })
      .catch(() => {
        // Only clear local user state if refresh failed and tokens were cleared
        if (!getToken()) {
          setUser(null);
        }
      })
      .finally(() => setAuthChecking(false));

    return subscribeSync((topic) => {
      if (topic === 'auth') {
        const nextToken = getToken();
        setUser(nextToken ? getCachedUser() : null);
      }
    });
  }, []);

  const handleLogout = () => {
    clearAuthTokens();
    setUser(null);
    window.location.href = '/';
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-bold text-white shadow-lg shadow-indigo-500/25">
            D
          </span>
          <span className="text-lg font-bold tracking-tight text-white">
            Digi<span className="text-indigo-400">Market</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1.5 text-sm font-medium lg:flex">
          <Link href="/" className={navItemClass('/')}>
            Home
          </Link>
          <Link href="/marketplace" className={navItemClass('/marketplace')}>
            Marketplace
          </Link>
          <Link href="/pricing" className={navItemClass('/pricing')}>
            Pricing
          </Link>
          <Link href="/contact" className={navItemClass('/contact')}>
            Contact
          </Link>
          {user && (
            <>
              <Link href="/cart" className={navItemClass('/cart')}>
                Cart
              </Link>
              <Link href="/dashboard" className={navItemClass('/dashboard')}>
                My Library
              </Link>
              <Link href="/support" className={navItemClass('/support')}>
                Support
              </Link>
            </>
          )}
          {(user?.role === 'SELLER' || user?.role === 'ADMIN') && (
            <Link
              href="/seller"
              className={`rounded-full px-3 py-1 transition-all duration-200 hover:-translate-y-0.5 hover:bg-indigo-500/30 hover:text-white active:scale-95 active:ring-2 active:ring-indigo-400/60 ${
                pathname.startsWith('/seller')
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30 ring-1 ring-indigo-400/60'
                  : 'bg-indigo-500/15 text-indigo-300'
              }`}
            >
              Seller Admin
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className={`rounded-full px-3 py-1 transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-500/30 hover:text-white active:scale-95 active:ring-2 active:ring-amber-400/60 ${
                pathname.startsWith('/admin')
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-md shadow-amber-500/30 ring-1 ring-amber-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              Owner Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <select
            aria-label="Currency"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value);
              localStorage.setItem('dm_currency', e.target.value);
              window.dispatchEvent(new Event('dm_currency_change'));
              broadcastSync('currency');
            }}
            className="rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-300"
          >
            <option value="INR">INR ₹</option>
            <option value="USD">USD $</option>
            <option value="EUR">EUR €</option>
          </select>

          <div className="hidden items-center gap-2 sm:flex">
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500"
                >
                  {user.name.split(' ')[0]}
                </Link>
                <button
                  onClick={handleLogout}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:text-white"
                >
                  Sign out
                </button>
              </>
            ) : authChecking ? (
              <div className="h-7 w-24 animate-pulse rounded-lg bg-slate-800" />
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:text-white"
                >
                  Sign in
                </Link>
                <Link
                  href="/login?mode=register"
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:bg-indigo-500"
                >
                  Start Selling
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            aria-label="Toggle Menu"
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 lg:hidden"
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="border-t border-slate-800 bg-slate-950 px-4 py-4 lg:hidden">
          <div className="flex flex-col space-y-2.5 text-sm font-medium text-slate-300">
            <Link href="/" onClick={() => setMenuOpen(false)}>
              Home
            </Link>
            <Link href="/marketplace" onClick={() => setMenuOpen(false)}>
              Marketplace
            </Link>
            <Link href="/pricing" onClick={() => setMenuOpen(false)}>
              Pricing
            </Link>
            <Link href="/contact" onClick={() => setMenuOpen(false)}>
              Contact
            </Link>
            {user ? (
              <>
                <Link href="/cart" onClick={() => setMenuOpen(false)}>
                  Cart
                </Link>
                <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
                  My Library
                </Link>
                <Link href="/support" onClick={() => setMenuOpen(false)}>
                  Support
                </Link>
                {(user.role === 'SELLER' || user.role === 'ADMIN') && (
                  <Link
                    href="/seller"
                    onClick={() => setMenuOpen(false)}
                    className="text-indigo-300"
                  >
                    Seller Admin
                  </Link>
                )}
                {user.role === 'ADMIN' && (
                  <Link
                    href="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="text-amber-300"
                  >
                    Owner Admin
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="pt-2 text-left text-xs text-red-400"
                >
                  Sign out
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 rounded-lg border border-slate-700 py-2 text-center text-xs"
                >
                  Sign in
                </Link>
                <Link
                  href="/login?mode=register"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 rounded-lg bg-indigo-600 py-2 text-center text-xs font-semibold text-white"
                >
                  Start Selling
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
