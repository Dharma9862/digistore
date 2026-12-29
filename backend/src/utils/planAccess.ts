import { prisma } from '../config/prisma';
import { AppError } from '../middleware/errorHandler';

export const SUBSCRIPTION_PLANS = {
  MONTHLY: {
    id: 'MONTHLY',
    name: 'Starter Physical Monthly',
    price: 499,
    yearlyPrice: 4999,
    durationDays: 30,
    commissionRate: 15,
    tier: 1,
  },
  YEARLY: {
    id: 'YEARLY',
    name: 'Starter Physical Yearly',
    price: 4999,
    yearlyPrice: 4999,
    durationDays: 365,
    commissionRate: 15,
    tier: 1,
  },
  STARTER_499: {
    id: 'STARTER_499',
    name: 'Starter Physical (₹499)',
    price: 499,
    yearlyPrice: 4999,
    durationDays: 30,
    commissionRate: 15,
    tier: 1,
  },
  GROWTH_699: {
    id: 'GROWTH_699',
    name: 'Growth Seller (₹699)',
    price: 699,
    yearlyPrice: 6999,
    durationDays: 30,
    commissionRate: 12,
    tier: 2,
  },
  PRO_999: {
    id: 'PRO_999',
    name: 'Pro Brand (₹999)',
    price: 999,
    yearlyPrice: 9999,
    durationDays: 30,
    commissionRate: 8,
    tier: 3,
  },
  ENTERPRISE_1999: {
    id: 'ENTERPRISE_1999',
    name: 'Enterprise Store (₹1,999)',
    price: 1999,
    yearlyPrice: 19999,
    durationDays: 30,
    commissionRate: 5,
    tier: 4,
  },
} as const;

export type SubscriptionPlanId = keyof typeof SUBSCRIPTION_PLANS;

export function getSellerPlanTier(seller: {
  isPlatformOwner?: boolean;
  physicalSubscriptionActive?: boolean;
  physicalSubscriptionPlan?: string | null;
  physicalSubscriptionEndsAt?: Date | null;
}): number {
  if (seller.isPlatformOwner) return 4;
  if (!seller.physicalSubscriptionActive) return 0;
  if (seller.physicalSubscriptionEndsAt && seller.physicalSubscriptionEndsAt < new Date()) {
    return 0;
  }
  const planKey = seller.physicalSubscriptionPlan as SubscriptionPlanId | null;
  if (planKey && SUBSCRIPTION_PLANS[planKey]) {
    return SUBSCRIPTION_PLANS[planKey].tier;
  }
  return 1;
}

export async function requireSellerPlanTier(
  userId: string,
  role: string,
  minTier: number,
  featureName: string,
  requiredPlanLabel: string
) {
  if (role === 'ADMIN') return;
  const seller = await prisma.sellerProfile.findUnique({
    where: { userId },
    select: {
      isPlatformOwner: true,
      physicalSubscriptionActive: true,
      physicalSubscriptionPlan: true,
      physicalSubscriptionEndsAt: true,
    },
  });
  if (!seller) {
    throw new AppError('Seller profile not found', 404);
  }
  const currentTier = getSellerPlanTier(seller);
  if (currentTier < minTier) {
    throw new AppError(
      `${featureName} requires the ${requiredPlanLabel} plan or higher. Upgrade on /pricing.`,
      403
    );
  }
}
