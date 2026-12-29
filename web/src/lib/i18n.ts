export type Lang = 'EN' | 'HI';
export type Currency = 'INR' | 'USD' | 'EUR';

export const DICTIONARY: Record<Lang, Record<string, string>> = {
  EN: {
    explore: 'Explore',
    compare: 'Compare',
    sell: 'Sell Digital Goods',
    browseStore: 'Browse Store',
    buyNow: 'Buy Now with Razorpay',
    addToCart: '+ Add to Cart',
  },
  HI: {
    explore: 'खोजें',
    compare: 'तुलना करें',
    sell: 'डिजिटल उत्पाद बेचें',
    browseStore: 'स्टोर देखें',
    buyNow: 'अभी खरीदें (Razorpay)',
    addToCart: '+ कार्ट में जोड़ें',
  },
};

export function formatCurrency(
  inrAmount: number | string,
  currency: Currency = 'INR',
  rates: Record<string, number> = { INR: 1, USD: 0.012, EUR: 0.011 }
): string {
  const num = Number(inrAmount) || 0;
  const rate = rates[currency] ?? 1;
  const converted = num * rate;
  if (currency === 'USD') return `$${converted.toFixed(2)}`;
  if (currency === 'EUR') return `€${converted.toFixed(2)}`;
  return `₹${converted.toFixed(0)}`;
}
