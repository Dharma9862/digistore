import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
router.use(authenticate, requireRole('ADMIN'));

// Admin overview metrics
router.get('/overview', async (_req: AuthRequest, res: Response, next) => {
  try {
    const [
      totalUsers,
      totalSellers,
      totalProducts,
      pendingProducts,
      pendingPayouts,
      revenueAgg,
      commissionAgg,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.sellerProfile.count(),
      prisma.product.count(),
      prisma.product.count({ where: { status: 'PENDING' } }),
      prisma.payout.count({ where: { status: 'REQUESTED' } }),
      prisma.order.aggregate({
        where: { status: 'PAID' },
        _sum: { totalAmount: true },
        _count: true,
      }),
      prisma.orderItem.aggregate({
        where: { order: { status: 'PAID' } },
        _sum: { platformCommission: true },
      }),
    ]);

    res.json({
      stats: {
        totalUsers,
        totalSellers,
        totalProducts,
        pendingProducts,
        pendingPayouts,
        paidOrdersCount: revenueAgg._count,
        grossRevenue: revenueAgg._sum.totalAmount || 0,
        platformCommissionEarned: commissionAgg._sum.platformCommission || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// List all products with optional status & search filter
router.get('/products', async (req: AuthRequest, res: Response, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const products = await prisma.product.findMany({
      where: {
        ...(status && status !== 'ALL'
          ? { status: status as 'PENDING' | 'APPROVED' | 'REJECTED' | 'DRAFT' }
          : {}),
        ...(q ? { title: { contains: q } } : {}),
      },
      include: {
        category: true,
        seller: { select: { id: true, storeName: true, isPlatformOwner: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ products });
  } catch (err) {
    next(err);
  }
});

// Approve / reject / feature / sponsor a product
router.patch('/products/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z
      .object({
        status: z.enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']).optional(),
        isFeatured: z.boolean().optional(),
        isSponsored: z.boolean().optional(),
      })
      .parse(req.body);

    const product = await prisma.product.update({
      where: { id: String(req.params.id) },
      data,
    });
    await prisma.auditLog.create({
      data: {
        actorId: req.user!.userId,
        action: 'UPDATE_PRODUCT',
        targetType: 'Product',
        targetId: product.id,
        details: data,
      },
    });
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// List all users & sellers
router.get('/users', async (_req: AuthRequest, res: Response, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        sellerProfile: {
          select: {
            id: true,
            storeName: true,
            isPlatformOwner: true,
            isVerified: true,
            commissionRate: true,
            availableBalance: true,
            totalEarned: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

// Toggle user active status or role
router.patch('/users/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z
      .object({
        isActive: z.boolean().optional(),
        role: z.enum(['USER', 'SELLER', 'ADMIN']).optional(),
      })
      .parse(req.body);

    const user = await prisma.user.update({
      where: { id: String(req.params.id) },
      data,
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

// Update seller verification or custom commission rate
router.patch('/sellers/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z
      .object({
        commissionRate: z.number().min(0).max(90).nullable().optional(),
        isVerified: z.boolean().optional(),
      })
      .parse(req.body);

    const seller = await prisma.sellerProfile.update({
      where: { id: String(req.params.id) },
      data,
    });
    res.json({ seller });
  } catch (err) {
    next(err);
  }
});

// List recent orders
router.get('/orders', async (_req: AuthRequest, res: Response, next) => {
  try {
    const orders = await prisma.order.findMany({
      include: {
        buyer: { select: { name: true, email: true } },
        items: {
          include: {
            product: { select: { title: true } },
            seller: { select: { storeName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// List payout requests
router.get('/payouts', async (_req: AuthRequest, res: Response, next) => {
  try {
    const payouts = await prisma.payout.findMany({
      include: {
        seller: {
          select: {
            id: true,
            storeName: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { requestedAt: 'desc' },
    });
    res.json({ payouts });
  } catch (err) {
    next(err);
  }
});

// Process payout (mark COMPLETED with transactionRef, or REJECTED to refund seller balance)
router.patch('/payouts/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const { status, transactionRef, adminNote } = z
      .object({
        status: z.enum(['PROCESSING', 'COMPLETED', 'REJECTED']),
        transactionRef: z.string().optional(),
        adminNote: z.string().optional(),
      })
      .parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const payout = await tx.payout.findUnique({ where: { id: String(req.params.id) } });
      if (!payout) throw new AppError('Payout not found', 404);
      if (payout.status === 'COMPLETED' || payout.status === 'REJECTED') {
        throw new AppError('Payout already finalized', 400);
      }

      if (status === 'REJECTED') {
        await tx.sellerProfile.update({
          where: { id: payout.sellerId },
          data: { availableBalance: { increment: payout.amount } },
        });
      }

      return tx.payout.update({
        where: { id: payout.id },
        data: {
          status,
          transactionRef,
          adminNote,
          processedAt: status === 'COMPLETED' || status === 'REJECTED' ? new Date() : null,
        },
      });
    });

    res.json({ payout: updated });
  } catch (err) {
    next(err);
  }
});

// Category management
router.get('/categories', async (_req: AuthRequest, res: Response, next) => {
  try {
    const categories = await prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req: AuthRequest, res: Response, next) => {
  try {
    const { name, description } = z
      .object({
        name: z.string().min(2).max(60),
        description: z.string().max(200).optional(),
      })
      .parse(req.body);

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const category = await prisma.category.create({
      data: { name, slug, description, status: 'APPROVED' },
    });
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.patch('/categories/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    const { status } = z
      .object({ status: z.enum(['APPROVED', 'REJECTED', 'PENDING']) })
      .parse(req.body);

    const category = await prisma.category.update({
      where: { id: String(req.params.id) },
      data: { status },
    });
    res.json({ category });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    await prisma.category.delete({ where: { id: String(req.params.id) } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Platform settings
router.get('/settings', async (_req: AuthRequest, res: Response, next) => {
  try {
    const rows = await prisma.platformSetting.findMany();
    const settings: Record<string, string> = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z.record(z.string(), z.string()).parse(req.body);
    await Promise.all(
      Object.entries(data).map(([key, value]) =>
        prisma.platformSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        })
      )
    );
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

// Audit Logs
router.get('/audit-logs', async (_req: AuthRequest, res: Response, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// Copyright / DMCA Reports
router.get('/copyright-reports', async (_req: AuthRequest, res: Response, next) => {
  try {
    const reports = await prisma.copyrightReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ reports });
  } catch (err) {
    next(err);
  }
});

// Trigger JSON snapshot backup of key marketplace tables
router.post('/run-backup', async (req: AuthRequest, res: Response, next) => {
  try {
    const fs = await import('fs');
    const path = await import('path');
    const backupDir = path.resolve('./backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });

    const [usersCount, productsCount, ordersCount] = await Promise.all([
      prisma.user.count(),
      prisma.product.count(),
      prisma.order.count(),
    ]);

    const fileName = `snapshot-${Date.now()}.json`;
    fs.writeFileSync(
      path.join(backupDir, fileName),
      JSON.stringify({ timestamp: new Date().toISOString(), usersCount, productsCount, ordersCount }, null, 2)
    );

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.userId,
        action: 'RUN_BACKUP',
        targetType: 'System',
        targetId: fileName,
      },
    });

    res.json({ fileName, usersCount, productsCount, ordersCount });
  } catch (err) {
    next(err);
  }
});

export default router;
