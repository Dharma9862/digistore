'use client';

import { useEffect, useState } from 'react';
import { apiFetch, getCachedResponse, subscribeSync } from '@/lib/api';
import { Currency, formatCurrency } from '@/lib/i18n';

export function useCurrency() {
  const [currency, setCurrency] = useState<Currency>('INR');
  const [rates, setRates] = useState<Record<string, number>>({
    INR: 1,
    USD: 0.012,
    EUR: 0.011,
  });

  useEffect(() => {
    const sync = () => {
      const saved = localStorage.getItem('dm_currency') as Currency | null;
      if (saved === 'INR' || saved === 'USD' || saved === 'EUR') {
        setCurrency(saved);
      }
    };
    const cachedFx = getCachedResponse<{ rates: Record<string, number> }>('/integrations/fx-rates');
    Promise.resolve().then(() => {
      sync();
      if (cachedFx?.rates) setRates(cachedFx.rates);
    });

    window.addEventListener('dm_currency_change', sync);
    const unsubSync = subscribeSync((topic) => {
      if (topic === 'currency' || topic === 'all') sync();
    });

    apiFetch<{ rates: Record<string, number> }>('/integrations/fx-rates')
      .then((res) => {
        if (res.rates) setRates(res.rates);
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('dm_currency_change', sync);
      unsubSync();
    };
  }, []);

  const formatPrice = (inrAmount: number | string) =>
    formatCurrency(inrAmount, currency, rates);

  return { currency, rates, formatPrice };
}
