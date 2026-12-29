export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'SELLER' | 'ADMIN';
  sellerProfile?: {
    id: string;
    storeName: string;
    slug: string;
    isPlatformOwner: boolean;
    availableBalance: string;
    pendingBalance: string;
    totalEarned: string;
    payoutMethod: 'UPI' | 'BANK';
    upiId?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    physicalSubscriptionActive?: boolean;
    physicalSubscriptionPlan?: string | null;
    physicalSubscriptionEndsAt?: string | null;
  } | null;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  price: string;
  compareAtPrice?: string | null;
  flashSalePrice?: string | null;
  flashSaleEndsAt?: string | null;
  wholesaleMinQty?: number | null;
  wholesalePrice?: string | null;
  currency: string;
  thumbnailUrl: string;
  previewImages?: string[] | null;
  videoUrl?: string | null;
  demoUrl?: string | null;
  productType?: 'DIGITAL' | 'PHYSICAL';
  fileName?: string | null;
  fileSizeBytes: number;
  stockQuantity?: number | null;
  shippingInfo?: string | null;
  version: string;
  licenseType: 'PERSONAL' | 'COMMERCIAL' | 'EXTENDED';
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';
  isFeatured: boolean;
  downloadsCount: number;
  ratingAvg: string;
  ratingCount: number;
  category?: { id: string; name: string; slug: string } | null;
  seller: {
    id: string;
    storeName: string;
    slug: string;
    isPlatformOwner: boolean;
    isVerified: boolean;
    hasWhatsappHelpline?: boolean;
  };
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('dm_access_token');
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('dm_refresh_token');
}

export function getCachedUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('dm_user');
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: User | null) {
  if (typeof window === 'undefined') return;
  if (user) {
    localStorage.setItem('dm_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('dm_user');
  }
}

export function setAuthTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('dm_access_token', accessToken);
  localStorage.setItem('dm_refresh_token', refreshToken);
  broadcastSync('auth');
}

export function clearAuthTokens() {
  localStorage.removeItem('dm_access_token');
  localStorage.removeItem('dm_refresh_token');
  localStorage.removeItem('dm_user');
  invalidateApiCache();
  broadcastSync('auth');
}

const memoryCache = new Map<string, { data: unknown; ts: number }>();
const inflightGets = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 60_000;

let syncChannel: BroadcastChannel | null = null;
function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel('digimarket_sync');
  }
  return syncChannel;
}

export function broadcastSync(topic: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('dm_sync', { detail: { topic } }));
  try {
    getSyncChannel()?.postMessage({ topic, ts: Date.now() });
  } catch {}
}

export function invalidateApiCache(prefix?: string) {
  for (const key of memoryCache.keys()) {
    if (!prefix || key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
  if (typeof window !== 'undefined') {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k?.startsWith('dm_api_cache:')) {
          const path = k.slice('dm_api_cache:'.length);
          if (!prefix || path.startsWith(prefix)) {
            localStorage.removeItem(k);
          }
        }
      }
    } catch {}
  }
}

export function getCachedResponse<T>(path: string): T | null {
  const mem = memoryCache.get(path);
  if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
    return mem.data as T;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(`dm_api_cache:${path}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { data: T; ts: number };
        if (Date.now() - parsed.ts < CACHE_TTL_MS * 5) {
          memoryCache.set(path, parsed);
          return parsed.data;
        }
      }
    } catch {}
  }
  return null;
}

function setCachedResponse(path: string, data: unknown) {
  const entry = { data, ts: Date.now() };
  memoryCache.set(path, entry);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`dm_api_cache:${path}`, JSON.stringify(entry));
    } catch {}
  }
}

export function subscribeSync(callback: (topic: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocal = (e: Event) => {
    const detail = (e as CustomEvent<{ topic?: string }>).detail;
    callback(detail?.topic || 'all');
  };
  const ch = getSyncChannel();
  const onBroadcast = (e: MessageEvent<{ topic?: string }>) => {
    callback(e.data?.topic || 'all');
  };
  window.addEventListener('dm_sync', onLocal);
  ch?.addEventListener('message', onBroadcast);
  return () => {
    window.removeEventListener('dm_sync', onLocal);
    ch?.removeEventListener('message', onBroadcast);
  };
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            clearAuthTokens();
          }
          return null;
        }
        const data = (await res.json()) as {
          accessToken?: string;
          refreshToken?: string;
        };
        if (data.accessToken && data.refreshToken) {
          setAuthTokens(data.accessToken, data.refreshToken);
          return data.accessToken;
        }
        return null;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  _retried = false
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();

  if (method === 'GET' && !_retried) {
    const existing = inflightGets.get(path);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const run = async (): Promise<T> => {
    const token = getToken();
    const isFormData = options.body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });

    if (
      res.status === 401 &&
      !_retried &&
      !path.startsWith('/auth/refresh') &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/register')
    ) {
      const newAccessToken = await refreshAccessToken();
      if (newAccessToken) {
        return apiFetch<T>(path, options, true);
      }
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }

    if (method === 'GET') {
      setCachedResponse(path, data);
    } else {
      const rootPrefix = `/${path.split('/').filter(Boolean)[0] || ''}`;
      invalidateApiCache(rootPrefix);
      broadcastSync(rootPrefix);
    }

    return data as T;
  };

  if (method === 'GET' && !_retried) {
    const p = run().finally(() => {
      inflightGets.delete(path);
    });
    inflightGets.set(path, p);
    return p;
  }

  return run();
}
