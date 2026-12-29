import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// Buyer: list own return requests
router.get('/mine', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const returns = await prisma.returnRequest.findMany({
      where: { userId: req.user!.userId },
      include: { order: { select: { orderNumber: true, totalAmount: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ returns });
  } catch (err) {
    next(err);
  }
});

// Buyer: submit return / refund / exchange request
router.post('/', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { orderId, reason, requestType } = z
      .object({
        orderId: z.string(),
        reason: z.string().min(10).max(1000),
        requestType: z.enum(['RETURN', 'REFUND', 'EXCHANGE']).default('RETURN'),
      })
      .parse(req.body);

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.buyerId !== req.user!.userId) {
      throw new AppError('Order not found', 404);
    }

    const request = await prisma.returnRequest.create({
      data: {
        orderId,
        userId: req.user!.userId,
        reason: `[${requestType}] ${reason}`,
      },
    });
    res.status(201).json({ returnRequest: request });
  } catch (err) {
    next(err);
  }
});

// Admin: list all return requests
router.get(
  '/admin',
  authenticate,
  requireRole('ADMIN'),
  async (_req: AuthRequest, res: Response, next) => {
    try {
      const returns = await prisma.returnRequest.findMany({
        include: {
          user: { select: { name: true, email: true } },
          order: { select: { orderNumber: true, totalAmount: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ returns });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: approve/reject/refund return request
router.patch(
  '/admin/:id',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const { status, adminNote } = z
        .object({
          status: z.enum(['APPROVED', 'REJECTED', 'REFUNDED']),
          adminNote: z.string().optional(),
        })
        .parse(req.body);

      const updated = await prisma.returnRequest.update({
        where: { id: String(req.params.id) },
        data: { status, adminNote },
      });
      res.json({ returnRequest: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
