import { Router, Response } from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { requireSellerPlanTier, SUBSCRIPTION_PLANS } from '../utils/planAccess';

const router = Router();
router.use(authenticate, requireRole('SELLER', 'ADMIN'));

const razorpay =
  env.razorpayKeyId && env.razorpayKeySecret
    ? new Razorpay({
        key_id: env.razorpayKeyId,
        key_secret: env.razorpayKeySecret,
      })
    : null;

// Seller dashboard overview
router.get('/dashboard', async (req: AuthRequest, res: Response, next) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    const [productsCount, recentSales, payouts, ownerProfile] = await Promise.all([
      prisma.product.count({ where: { sellerId: seller.id } }),
      prisma.orderItem.findMany({
        where: { sellerId: seller.id, order: { status: 'PAID' } },
        include: {
          product: { select: { title: true, slug: true } },
          order: { select: { orderNumber: true, createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.payout.findMany({
        where: { sellerId: seller.id },
        orderBy: { requestedAt: 'desc' },
        take: 20,
      }),
      prisma.sellerProfile.findFirst({
        where: { isPlatformOwner: true },
        select: { whatsappHelpline: true },
      }),
    ]);

    const { whatsappHelpline: sellerOwnWhatsapp, ...safeSeller } = seller;

    res.json({
      seller: {
        ...safeSeller,
        hasWhatsappHelpline: Boolean(sellerOwnWhatsapp),
      },
      platformAdminWhatsapp: ownerProfile?.whatsappHelpline || null,
      stats: {
        productsCount,
        totalSales: recentSales.length,
        availableBalance: seller.availableBalance,
        pendingBalance: seller.pendingBalance,
        totalEarned: seller.totalEarned,
      },
      recentSales,
      payouts,
    });
  } catch (err) {
    next(err);
  }
});

// Update payout details (UPI / Bank)
router.put('/payout-settings', async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z
      .object({
        payoutMethod: z.enum(['UPI', 'BANK']),
        upiId: z.string().optional(),
        bankAccountName: z.string().optional(),
        bankAccountNumber: z.string().optional(),
        bankIfsc: z.string().optional(),
      })
      .parse(req.body);

    const seller = await prisma.sellerProfile.update({
      where: { userId: req.user!.userId },
      data,
    });
    res.json({ seller });
  } catch (err) {
    next(err);
  }
});

// Request payout from available balance
router.post('/payouts/request', async (req: AuthRequest, res: Response, next) => {
  try {
    const { amount } = z.object({ amount: z.number().min(100) }).parse(req.body);

    const payout = await prisma.$transaction(async (tx) => {
      const seller = await tx.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });
      if (!seller) throw new AppError('Seller profile not found', 404);
      if (Number(seller.availableBalance) < amount) {
        throw new AppError('Insufficient available balance', 400);
      }
      if (seller.payoutMethod === 'UPI' && !seller.upiId) {
        throw new AppError('Please configure your UPI ID first', 400);
      }
      if (
        seller.payoutMethod === 'BANK' &&
        (!seller.bankAccountNumber || !seller.bankIfsc)
      ) {
        throw new AppError('Please configure your bank details first', 400);
      }

      await tx.sellerProfile.update({
        where: { id: seller.id },
        data: { availableBalance: { decrement: amount } },
      });

      return tx.payout.create({
        data: {
          sellerId: seller.id,
          amount,
          payoutMethod: seller.payoutMethod,
          payoutDetails:
            seller.payoutMethod === 'UPI'
              ? { upiId: seller.upiId }
              : {
                  bankAccountName: seller.bankAccountName,
                  bankAccountNumber: seller.bankAccountNumber,
                  bankIfsc: seller.bankIfsc,
                },
        },
      });
    });

    res.status(201).json({ payout });
  } catch (err) {
    next(err);
  }
});

// Physical Seller Subscription Plans
router.get('/subscription-plans', (_req: AuthRequest, res: Response) => {
  res.json({ plans: Object.values(SUBSCRIPTION_PLANS) });
});

// Create Razorpay order for Physical Seller Subscription
router.post('/subscription/create-order', async (req: AuthRequest, res: Response, next) => {
  try {
    const { plan, billingCycle } = z
      .object({
        plan: z.enum([
          'MONTHLY',
          'YEARLY',
          'STARTER_499',
          'GROWTH_699',
          'PRO_999',
          'ENTERPRISE_1999',
        ]),
        billingCycle: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
      })
      .parse(req.body);
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    const selected = SUBSCRIPTION_PLANS[plan];
    const effectivePrice =
      billingCycle === 'YEARLY' ? selected.yearlyPrice : selected.price;
    const amountInPaise = effectivePrice * 100;
    const receipt = `SUB-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    let razorpayOrderId: string;
    if (razorpay) {
      const rzpOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
      });
      razorpayOrderId = rzpOrder.id;
    } else {
      razorpayOrderId = `sub_dev_${crypto.randomBytes(6).toString('hex')}`;
    }

    const subscription = await prisma.sellerSubscription.create({
      data: {
        sellerId: seller.id,
        plan,
        amount: effectivePrice,
        razorpayOrderId,
      },
    });

    res.status(201).json({
      subscription,
      razorpay: {
        keyId: env.razorpayKeyId,
        orderId: razorpayOrderId,
        amount: amountInPaise,
        currency: 'INR',
      },
    });
  } catch (err) {
    next(err);
  }
});

// Verify Physical Seller Subscription payment
router.post('/subscription/verify', async (req: AuthRequest, res: Response, next) => {
  try {
    const { subscriptionId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = z
      .object({
        subscriptionId: z.string(),
        razorpayOrderId: z.string(),
        razorpayPaymentId: z.string(),
        razorpaySignature: z.string(),
      })
      .parse(req.body);

    const sub = await prisma.sellerSubscription.findUnique({
      where: { id: subscriptionId },
      include: { seller: true },
    });
    if (!sub || sub.seller.userId !== req.user!.userId) {
      throw new AppError('Subscription not found', 404);
    }

    if (env.razorpayKeySecret) {
      const expected = crypto
        .createHmac('sha256', env.razorpayKeySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');
      if (expected !== razorpaySignature) {
        throw new AppError('Invalid subscription payment signature', 400);
      }
    }

    const planInfo =
      SUBSCRIPTION_PLANS[sub.plan as keyof typeof SUBSCRIPTION_PLANS] ||
      SUBSCRIPTION_PLANS.MONTHLY;
    const isYearlyAmount = Number(sub.amount) >= planInfo.yearlyPrice && planInfo.yearlyPrice > planInfo.price;
    const durationDays = isYearlyAmount ? 365 : planInfo.durationDays;
    const now = new Date();
    const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const [, updatedSeller] = await prisma.$transaction([
      prisma.sellerSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'PAID',
          razorpayPaymentId,
          startsAt: now,
          endsAt,
        },
      }),
      prisma.sellerProfile.update({
        where: { id: sub.sellerId },
        data: {
          physicalSubscriptionActive: true,
          physicalSubscriptionPlan: sub.plan,
          physicalSubscriptionEndsAt: endsAt,
          commissionRate: planInfo.commissionRate,
        },
      }),
    ]);

    res.json({ seller: updatedSeller });
  } catch (err) {
    next(err);
  }
});

// Seller requests a new category (requires Platform Owner approval unless platform owner)
router.post('/categories', async (req: AuthRequest, res: Response, next) => {
  try {
    const { name, description } = z
      .object({
        name: z.string().min(2).max(60),
        description: z.string().max(200).optional(),
      })
      .parse(req.body);

    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const existing = await prisma.category.findUnique({ where: { slug } });
    if (existing) {
      throw new AppError('A category with this name already exists', 409);
    }

    const status =
      seller.isPlatformOwner || req.user!.role === 'ADMIN' ? 'APPROVED' : 'PENDING';

    const category = await prisma.category.create({
      data: {
        name,
        slug,
        description,
        status,
        requestedBySellerId: seller.id,
      },
    });

    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

// Customize Seller Storefront (name, bio, logo, banner)
router.put('/store-profile', async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z
      .object({
        storeName: z.string().min(2).max(80).optional(),
        bio: z.string().max(500).optional(),
        logoUrl: z.string().url().optional().or(z.literal('')),
        bannerUrl: z.string().url().optional().or(z.literal('')),
      })
      .parse(req.body);

    const seller = await prisma.sellerProfile.update({
      where: { userId: req.user!.userId },
      data: {
        ...(data.storeName ? { storeName: data.storeName } : {}),
        ...(data.bio !== undefined ? { bio: data.bio } : {}),
        ...(data.logoUrl !== undefined ? { logoUrl: data.logoUrl || null } : {}),
        ...(data.bannerUrl !== undefined ? { bannerUrl: data.bannerUrl || null } : {}),
      },
    });
    res.json({ seller });
  } catch (err) {
    next(err);
  }
});

// Update physical order tracking & shipping status
router.patch('/orders/:id/tracking', async (req: AuthRequest, res: Response, next) => {
  try {
    const { trackingNumber, status } = z
      .object({
        trackingNumber: z.string().min(3).max(100),
        status: z.enum(['SHIPPED', 'DELIVERED']),
      })
      .parse(req.body);

    const order = await prisma.order.update({
      where: { id: String(req.params.id) },
      data: { trackingNumber, status },
    });

    await prisma.notification.create({
      data: {
        userId: order.buyerId,
        title: `Order ${order.orderNumber} ${status}`,
        body: `Tracking number: ${trackingNumber}`,
      },
    });

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// Seller low-stock alerts
router.get('/low-stock', async (req: AuthRequest, res: Response, next) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    const physicalProducts = await prisma.product.findMany({
      where: { sellerId: seller.id, productType: 'PHYSICAL' },
      select: { id: true, title: true, stockQuantity: true, lowStockAlertAt: true, barcode: true },
    });
    const lowStock = physicalProducts.filter(
      (p) => (p.stockQuantity ?? 0) <= p.lowStockAlertAt
    );
    res.json({ lowStock });
  } catch (err) {
    next(err);
  }
});

// Seller customer directory
router.get('/customers', async (req: AuthRequest, res: Response, next) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    const items = await prisma.orderItem.findMany({
      where: { sellerId: seller.id, order: { status: 'PAID' } },
      include: {
        order: { include: { buyer: { select: { id: true, name: true, email: true } } } },
      },
    });

    const customerMap = new Map<
      string,
      { id: string; name: string; email: string; ordersCount: number; totalSpent: number }
    >();
    for (const item of items) {
      const b = item.order.buyer;
      const existing = customerMap.get(b.id) || {
        id: b.id,
        name: b.name,
        email: b.email,
        ordersCount: 0,
        totalSpent: 0,
      };
      existing.ordersCount += 1;
      existing.totalSpent += Number(item.price);
      customerMap.set(b.id, existing);
    }

    res.json({ customers: Array.from(customerMap.values()) });
  } catch (err) {
    next(err);
  }
});

// Verified sellers can set/update their WhatsApp Helpline (number is kept private via redirect)
router.patch('/whatsapp-helpline', async (req: AuthRequest, res: Response, next) => {
  try {
    const { whatsappHelpline } = z
      .object({
        whatsappHelpline: z.string().trim().max(25),
      })
      .parse(req.body);

    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    if (!seller.isVerified && !seller.isPlatformOwner && req.user!.role !== 'ADMIN') {
      throw new AppError(
        'Your seller account must be verified before adding a WhatsApp Helpline.',
        403
      );
    }

    const digits = whatsappHelpline.replace(/[^0-9]/g, '');
    if (digits.length > 0 && (digits.length < 10 || digits.length > 15)) {
      throw new AppError(
        'Enter a valid WhatsApp number with country code (10 to 15 digits).',
        400
      );
    }

    const updated = await prisma.sellerProfile.update({
      where: { id: seller.id },
      data: { whatsappHelpline: digits.length ? digits : null },
      select: {
        id: true,
        isVerified: true,
        whatsappHelpline: true,
      },
    });

    res.json({
      seller: {
        id: updated.id,
        isVerified: updated.isVerified,
        hasWhatsappHelpline: Boolean(updated.whatsappHelpline),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Bulk CSV product upload (lines: title,shortDescription,description,price,productType,stockQuantity)
router.post('/products/bulk-csv', async (req: AuthRequest, res: Response, next) => {
  try {
    await requireSellerPlanTier(
      req.user!.userId,
      req.user!.role,
      2,
      'Bulk CSV upload',
      'Growth Seller (₹699)'
    );
    const { csvText } = z.object({ csvText: z.string().min(10) }).parse(req.body);
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (!seller) throw new AppError('Seller profile not found', 404);

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.toLowerCase().startsWith('title,'));

    if (lines.length === 0 || lines.length > 50) {
      throw new AppError('Provide between 1 and 50 CSV rows', 400);
    }

    const hasPhysicalSub =
      seller.isPlatformOwner ||
      (seller.physicalSubscriptionActive &&
        seller.physicalSubscriptionEndsAt !== null &&
        seller.physicalSubscriptionEndsAt > new Date());

    const created = [];
    for (const line of lines) {
      const [title, shortDescription, description, priceStr, typeStr, stockStr] = line
        .split(',')
        .map((c) => c.trim());
      if (!title || !shortDescription || !description || !priceStr) continue;

      const productType = typeStr?.toUpperCase() === 'PHYSICAL' ? 'PHYSICAL' : 'DIGITAL';
      if (productType === 'PHYSICAL' && !hasPhysicalSub) {
        throw new AppError('Physical Seller Subscription required for PHYSICAL CSV rows', 403);
      }

      const slug =
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') +
        '-' +
        Math.random().toString(36).slice(2, 6);

      const p = await prisma.product.create({
        data: {
          sellerId: seller.id,
          title,
          slug,
          shortDescription,
          description,
          price: Number(priceStr) || 0,
          thumbnailUrl:
            'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=900&auto=format&fit=crop',
          productType,
          stockQuantity: productType === 'PHYSICAL' ? Number(stockStr) || 10 : null,
          status: seller.isPlatformOwner || req.user!.role === 'ADMIN' ? 'APPROVED' : 'PENDING',
        },
      });
      created.push(p);
    }

    res.status(201).json({ count: created.length, products: created });
  } catch (err) {
    next(err);
  }
});

export default router;
