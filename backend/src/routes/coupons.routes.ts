import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// Validate a coupon code for an order subtotal
router.post('/validate', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { code, subtotal } = z
      .object({
        code: z.string().min(2),
        subtotal: z.number().min(0),
      })
      .parse(req.body);

    const coupon = await prisma.coupon.findUnique({
      where: { code: code.trim().toUpperCase() },
    });
    if (!coupon || !coupon.isActive) {
      throw new AppError('Invalid or inactive coupon code', 404);
    }
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new AppError('Coupon has expired', 400);
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new AppError('Coupon usage limit reached', 400);
    }
    if (coupon.minOrderAmount !== null && subtotal < Number(coupon.minOrderAmount)) {
      throw new AppError(`Minimum order of ₹${coupon.minOrderAmount} required`, 400);
    }

    let discount = Number(((subtotal * coupon.discountPercent) / 100).toFixed(2));
    if (coupon.maxDiscount !== null) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }

    res.json({
      coupon: {
        code: coupon.code,
        discountPercent: coupon.discountPercent,
        discountAmount: discount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// List coupons (Admin sees all; Seller sees own)
router.get(
  '/',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      if (req.user!.role === 'ADMIN') {
        const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
        res.json({ coupons });
        return;
      }
      const seller = await prisma.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });
      const coupons = await prisma.coupon.findMany({
        where: { sellerId: seller?.id || '' },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ coupons });
    } catch (err) {
      next(err);
    }
  }
);

// Create coupon (Seller or Admin)
router.post(
  '/',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = z
        .object({
          code: z.string().min(3).max(24),
          discountPercent: z.number().int().min(1).max(90),
          maxDiscount: z.number().min(1).optional(),
          minOrderAmount: z.number().min(0).optional(),
          usageLimit: z.number().int().min(1).optional(),
        })
        .parse(req.body);

      const seller = await prisma.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });

      const coupon = await prisma.coupon.create({
        data: {
          code: data.code.trim().toUpperCase(),
          discountPercent: data.discountPercent,
          maxDiscount: data.maxDiscount,
          minOrderAmount: data.minOrderAmount,
          usageLimit: data.usageLimit,
          sellerId: req.user!.role === 'ADMIN' ? null : seller?.id || null,
        },
      });
      res.status(201).json({ coupon });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await prisma.coupon.delete({ where: { id: String(req.params.id) } });
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
