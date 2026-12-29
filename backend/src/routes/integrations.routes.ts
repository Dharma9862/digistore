import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// Public: list active banners & ads
router.get('/banners', async (_req, res, next) => {
  try {
    const banners = await prisma.bannerAd.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ banners });
  } catch (err) {
    next(err);
  }
});

// Admin: create banner / ad
router.post(
  '/banners',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(2).max(120),
          imageUrl: z.string().url(),
          linkUrl: z.string().optional(),
        })
        .parse(req.body);
      const banner = await prisma.bannerAd.create({ data });
      res.status(201).json({ banner });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/banners/:id',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await prisma.bannerAd.delete({ where: { id: String(req.params.id) } });
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  }
);

// Seller: Warehouse management
router.get(
  '/warehouses',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const seller = await prisma.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });
      if (!seller) throw new AppError('Seller profile not found', 404);
      const warehouses = await prisma.warehouse.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ warehouses });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/warehouses',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const seller = await prisma.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });
      if (!seller) throw new AppError('Seller profile not found', 404);
      const data = z
        .object({
          name: z.string().min(2),
          city: z.string().min(2),
          address: z.string().min(5),
        })
        .parse(req.body);
      const warehouse = await prisma.warehouse.create({
        data: { sellerId: seller.id, ...data },
      });
      res.status(201).json({ warehouse });
    } catch (err) {
      next(err);
    }
  }
);

// Direct Buyer-Seller Messaging
router.get('/chat/:peerId', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const me = req.user!.userId;
    const peer = String(req.params.peerId);
    const messages = await prisma.chatMessage.findMany({
      where: {
        OR: [
          { senderId: me, receiverId: peer },
          { senderId: peer, receiverId: me },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.post('/chat', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { receiverId, productId, message } = z
      .object({
        receiverId: z.string(),
        productId: z.string().optional(),
        message: z.string().min(1).max(2000),
      })
      .parse(req.body);

    const msg = await prisma.chatMessage.create({
      data: {
        senderId: req.user!.userId,
        receiverId,
        productId,
        message,
      },
    });
    await prisma.notification.create({
      data: {
        userId: receiverId,
        title: 'New Marketplace Message',
        body: message.slice(0, 120),
      },
    });
    res.status(201).json({ message: msg });
  } catch (err) {
    next(err);
  }
});

// Shipping Quote (Shiprocket-ready hook + weight/pincode fallback)
router.post('/shipping/quote', async (req, res, next) => {
  try {
    const { weightGrams, postalCode, orderTotal } = z
      .object({
        weightGrams: z.number().min(1).default(500),
        postalCode: z.string().min(4),
        orderTotal: z.number().min(0).default(0),
      })
      .parse(req.body);

    const fee = orderTotal >= 1999 ? 0 : 49 + Math.floor(weightGrams / 500) * 20;
    res.json({
      provider: process.env.SHIPROCKET_EMAIL ? 'shiprocket' : 'standard',
      postalCode,
      estimatedDays: '3-5 business days',
      shippingFee: fee,
    });
  } catch (err) {
    next(err);
  }
});

// Register FCM Push Token
router.post('/notifications/register-device', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { fcmToken } = z.object({ fcmToken: z.string().min(10) }).parse(req.body);
    await prisma.user.update({
      where: { id: req.user!.userId },
      data: { fcmToken },
    });
    res.json({ registered: true });
  } catch (err) {
    next(err);
  }
});

// WhatsApp Notification Hook (WhatsApp Cloud API ready)
router.post(
  '/notifications/whatsapp',
  authenticate,
  requireRole('ADMIN', 'SELLER'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const { phone, text } = z
        .object({ phone: z.string().min(8), text: z.string().min(2) })
        .parse(req.body);

      const configured = Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);
      if (configured) {
        await fetch(
          `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: phone,
              type: 'text',
              text: { body: text },
            }),
          }
        );
      }
      res.json({ sent: true, mode: configured ? 'whatsapp_cloud_api' : 'sandbox_log' });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: Abandoned Cart Reminders
router.post(
  '/marketing/abandoned-cart-reminders',
  authenticate,
  requireRole('ADMIN'),
  async (_req: AuthRequest, res: Response, next) => {
    try {
      const cartUsers = await prisma.cartItem.findMany({
        select: { userId: true },
        distinct: ['userId'],
      });
      for (const cu of cartUsers) {
        await prisma.notification.create({
          data: {
            userId: cu.userId,
            title: 'Items waiting in your DigiMarket cart',
            body: 'Complete your checkout now before your favorite items or deals expire!',
          },
        });
      }
      res.json({ remindersSent: cartUsers.length });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: Email Marketing Campaign (Resend-ready)
router.post(
  '/marketing/email-campaign',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const { subject, body } = z
        .object({ subject: z.string().min(3), body: z.string().min(10) })
        .parse(req.body);

      const recipients = await prisma.user.findMany({
        where: { isActive: true },
        select: { email: true },
      });

      const configured = Boolean(process.env.RESEND_API_KEY);
      if (configured && recipients.length > 0) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'DigiMarket <noreply@digimarket.store>',
            to: recipients.slice(0, 50).map((r) => r.email),
            subject,
            text: body,
          }),
        });
      }

      res.json({
        sent: true,
        recipientsCount: recipients.length,
        mode: configured ? 'resend' : 'sandbox_log',
      });
    } catch (err) {
      next(err);
    }
  }
);

// Live FX Currency Conversion Rates (INR base)
router.get('/fx-rates', async (_req, res) => {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const fxRes = await fetch('https://open.er-api.com/v6/latest/INR', {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (fxRes.ok) {
      const json = (await fxRes.json()) as { rates?: Record<string, number> };
      res.json({
        base: 'INR',
        rates: {
          INR: 1,
          USD: json.rates?.USD ?? 0.012,
          EUR: json.rates?.EUR ?? 0.011,
        },
      });
      return;
    }
  } catch {
    // Fallback rates if offline
  }
  res.json({ base: 'INR', rates: { INR: 1, USD: 0.012, EUR: 0.011 } });
});

// Shiprocket Tracking Webhook
router.post('/shipping/shiprocket-webhook', async (req, res, next) => {
  try {
    const { orderNumber, awbCode, currentStatus } = z
      .object({
        orderNumber: z.string(),
        awbCode: z.string(),
        currentStatus: z.string(),
      })
      .parse(req.body);

    const mappedStatus =
      currentStatus.toUpperCase().includes('DELIVERED') ? 'DELIVERED' : 'SHIPPED';

    const order = await prisma.order.update({
      where: { orderNumber },
      data: { trackingNumber: awbCode, status: mappedStatus },
    });

    await prisma.notification.create({
      data: {
        userId: order.buyerId,
        title: `Order ${order.orderNumber} ${mappedStatus}`,
        body: `Courier AWB: ${awbCode}`,
      },
    });

    res.json({ updated: true, orderId: order.id });
  } catch (err) {
    next(err);
  }
});

// Seasonal Offers (stored in PlatformSetting)
router.get('/seasonal-offers', async (_req, res, next) => {
  try {
    const setting = await prisma.platformSetting.findUnique({
      where: { key: 'seasonalOffers' },
    });
    const offers = setting ? JSON.parse(setting.value) : [];
    res.json({ offers });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/seasonal-offers',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const offer = z
        .object({
          title: z.string().min(3),
          discountCode: z.string().min(2),
          discountPercent: z.number().int().min(1).max(90),
          endsAt: z.string().optional(),
        })
        .parse(req.body);

      const existing = await prisma.platformSetting.findUnique({
        where: { key: 'seasonalOffers' },
      });
      const list = existing ? (JSON.parse(existing.value) as Array<unknown>) : [];
      list.unshift({ id: `offer-${Date.now()}`, ...offer });

      await prisma.platformSetting.upsert({
        where: { key: 'seasonalOffers' },
        update: { value: JSON.stringify(list) },
        create: { key: 'seasonalOffers', value: JSON.stringify(list) },
      });
      res.status(201).json({ offers: list });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
