import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate);

// Get user's cart items
router.get('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const items = await prisma.cartItem.findMany({
      where: { userId: req.user!.userId },
      include: {
        product: {
          include: {
            seller: { select: { storeName: true, isPlatformOwner: true } },
            variants: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

// Add or increment item in cart
router.post('/add', async (req: AuthRequest, res: Response, next) => {
  try {
    const { productId, variantId, quantity } = z
      .object({
        productId: z.string(),
        variantId: z.string().optional(),
        quantity: z.number().int().min(1).max(20).default(1),
      })
      .parse(req.body);

    const existing = await prisma.cartItem.findFirst({
      where: {
        userId: req.user!.userId,
        productId,
        variantId: variantId || null,
      },
    });

    const item = existing
      ? await prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: existing.quantity + quantity },
        })
      : await prisma.cartItem.create({
          data: {
            userId: req.user!.userId,
            productId,
            variantId: variantId || null,
            quantity,
          },
        });

    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
});

// Remove cart item
router.delete('/:id', async (req: AuthRequest, res: Response, next) => {
  try {
    await prisma.cartItem.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.userId },
    });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Clear cart
router.delete('/clear/all', async (req: AuthRequest, res: Response, next) => {
  try {
    await prisma.cartItem.deleteMany({ where: { userId: req.user!.userId } });
    res.json({ cleared: true });
  } catch (err) {
    next(err);
  }
});

// Wishlist: get items
router.get('/wishlist', async (req: AuthRequest, res: Response, next) => {
  try {
    const items = await prisma.wishlistItem.findMany({
      where: { userId: req.user!.userId },
      include: {
        product: {
          include: { seller: { select: { storeName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

// Wishlist: toggle product
router.post('/wishlist/toggle', async (req: AuthRequest, res: Response, next) => {
  try {
    const { productId } = z.object({ productId: z.string() }).parse(req.body);
    const existing = await prisma.wishlistItem.findUnique({
      where: { userId_productId: { userId: req.user!.userId, productId } },
    });

    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
      res.json({ wishlisted: false });
      return;
    }

    await prisma.wishlistItem.create({
      data: { userId: req.user!.userId, productId },
    });
    res.json({ wishlisted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
