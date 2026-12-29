import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import path from 'path';
import PDFDocument from 'pdfkit';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  ensureLocalUploadDir,
  getSignedDownloadUrl,
  verifyLocalDownloadSignature,
} from '../utils/storage';

const router = Router();

const razorpay =
  env.razorpayKeyId && env.razorpayKeySecret
    ? new Razorpay({
        key_id: env.razorpayKeyId,
        key_secret: env.razorpayKeySecret,
      })
    : null;

function generateLicenseKey(): string {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `DM-${seg()}-${seg()}-${seg()}-${seg()}`;
}

async function settlePaidOrder(orderId: string, paymentId: string, signature: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: { include: { seller: true } } },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.status === 'PAID') return order;

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'PAID',
        razorpayPaymentId: paymentId,
        razorpaySignature: signature,
      },
      include: { items: true },
    });

    // Credit each seller's available balance & increment product download counts
    for (const item of order.items) {
      await tx.sellerProfile.update({
        where: { id: item.sellerId },
        data: {
          availableBalance: { increment: item.sellerEarning },
          totalEarned: { increment: item.sellerEarning },
        },
      });
      const prod = await tx.product.update({
        where: { id: item.productId },
        data: {
          downloadsCount: { increment: 1 },
          ...(item.productId ? {} : {}),
        },
      });
      if (prod.productType === 'PHYSICAL' && prod.stockQuantity !== null) {
        const nextStock = Math.max(0, prod.stockQuantity - 1);
        await tx.product.update({
          where: { id: prod.id },
          data: { stockQuantity: nextStock },
        });
        if (nextStock <= prod.lowStockAlertAt) {
          await tx.notification.create({
            data: {
              userId: item.seller.userId,
              title: `Low Stock Alert: ${prod.title}`,
              body: `Only ${nextStock} unit(s) remaining in stock.`,
            },
          });
        }
      }
    }

    const earnedPoints = Math.floor(Number(order.totalAmount) / 100);
    if (earnedPoints > 0) {
      await tx.user.update({
        where: { id: order.buyerId },
        data: { loyaltyPoints: { increment: earnedPoints } },
      });
    }

    await tx.notification.create({
      data: {
        userId: order.buyerId,
        title: `Order ${order.orderNumber} Confirmed`,
        body: `Your payment of ₹${order.totalAmount} was verified. Earned ${earnedPoints} loyalty points!`,
      },
    });

    return updatedOrder;
  });
}

// Create Razorpay or COD order for cart items (supports coupons & 18% GST)
router.post('/create-razorpay-order', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { productIds, couponCode, paymentMethod, shippingAddress } = z
      .object({
        productIds: z.array(z.string()).min(1).max(20),
        couponCode: z.string().optional(),
        paymentMethod: z.enum(['RAZORPAY', 'COD']).default('RAZORPAY'),
        shippingAddress: z
          .object({
            fullName: z.string().min(2),
            phone: z.string().min(7),
            addressLine: z.string().min(5),
            city: z.string().min(2),
            postalCode: z.string().min(3),
          })
          .optional(),
      })
      .parse(req.body);

    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, status: 'APPROVED' },
      include: { seller: true },
    });
    if (products.length !== productIds.length) {
      throw new AppError('One or more products are unavailable', 400);
    }

    const hasPhysical = products.some((p) => p.productType === 'PHYSICAL');
    const hasDigital = products.some((p) => p.productType === 'DIGITAL');
    if (hasPhysical && !shippingAddress) {
      throw new AppError('Shipping address is required for physical products', 400);
    }
    if (paymentMethod === 'COD' && hasDigital) {
      throw new AppError('Cash on Delivery is only available for physical products', 400);
    }

    const subtotalAmount = Number(
      products.reduce((sum, p) => sum + Number(p.price), 0).toFixed(2)
    );
    let discountAmount = 0;
    let appliedCouponCode: string | null = null;

    if (couponCode && couponCode.trim()) {
      const coupon = await prisma.coupon.findUnique({
        where: { code: couponCode.trim().toUpperCase() },
      });
      if (
        coupon &&
        coupon.isActive &&
        (!coupon.expiresAt || coupon.expiresAt >= new Date()) &&
        (coupon.usageLimit === null || coupon.usedCount < coupon.usageLimit) &&
        (coupon.minOrderAmount === null || subtotalAmount >= Number(coupon.minOrderAmount))
      ) {
        discountAmount = Number(((subtotalAmount * coupon.discountPercent) / 100).toFixed(2));
        if (coupon.maxDiscount !== null) {
          discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
        }
        appliedCouponCode = coupon.code;
        await prisma.coupon.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
      }
    }

    const taxableAmount = Math.max(0, Number((subtotalAmount - discountAmount).toFixed(2)));
    const totalWeightGrams = products.reduce(
      (sum, p) => sum + (p.productType === 'PHYSICAL' ? p.weightGrams || 500 : 0),
      0
    );
    const shippingFee = hasPhysical
      ? subtotalAmount >= 1999
        ? 0
        : 49 + Math.floor(totalWeightGrams / 500) * 20
      : 0;
    const gstAmount = Number((taxableAmount * 0.18).toFixed(2));
    const totalAmount = Number((taxableAmount + gstAmount + shippingFee).toFixed(2));
    const amountInPaise = Math.round(totalAmount * 100);
    const orderNumber = `ORD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    let razorpayOrderId: string | null = null;
    if (paymentMethod === 'RAZORPAY') {
      if (razorpay && amountInPaise > 0) {
        const rzpOrder = await razorpay.orders.create({
          amount: amountInPaise,
          currency: 'INR',
          receipt: orderNumber,
        });
        razorpayOrderId = rzpOrder.id;
      } else {
        razorpayOrderId = `order_dev_${crypto.randomBytes(6).toString('hex')}`;
      }
    }

    const initialStatus =
      paymentMethod === 'COD' ? 'COD_PENDING' : amountInPaise === 0 ? 'PAID' : 'PENDING';

    const order = await prisma.order.create({
      data: {
        orderNumber,
        buyerId: req.user!.userId,
        subtotalAmount,
        discountAmount,
        shippingFee,
        gstAmount,
        totalAmount,
        couponCode: appliedCouponCode,
        paymentMethod,
        currency: 'INR',
        razorpayOrderId,
        shippingAddress: shippingAddress || undefined,
        status: initialStatus,
        items: {
          create: products.map((p) => {
            const price = Number(p.price);
            const rate = p.seller.isPlatformOwner
              ? 0
              : p.seller.commissionRate !== null
                ? Number(p.seller.commissionRate)
                : env.defaultCommissionPercent;
            const commission = Number(((price * rate) / 100).toFixed(2));
            const earning = Number((price - commission).toFixed(2));

            return {
              productId: p.id,
              sellerId: p.sellerId,
              price,
              platformCommission: commission,
              sellerEarning: earning,
              licenseKey: generateLicenseKey(),
            };
          }),
        },
      },
      include: { items: true },
    });

    res.status(201).json({
      order,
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

// Verify Razorpay checkout signature from Web or Android app
router.post('/verify-payment', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = z
      .object({
        orderId: z.string(),
        razorpayOrderId: z.string(),
        razorpayPaymentId: z.string(),
        razorpaySignature: z.string(),
      })
      .parse(req.body);

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.buyerId !== req.user!.userId) {
      throw new AppError('Order not found', 404);
    }

    if (env.razorpayKeySecret) {
      const expectedSig = crypto
        .createHmac('sha256', env.razorpayKeySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');

      if (expectedSig !== razorpaySignature) {
        throw new AppError('Invalid Razorpay payment signature', 400);
      }
    }

    const paidOrder = await settlePaidOrder(order.id, razorpayPaymentId, razorpaySignature);
    res.json({ order: paidOrder });
  } catch (err) {
    next(err);
  }
});

// Razorpay server-to-server webhook
router.post('/webhook/razorpay', async (req: Request, res: Response, next) => {
  try {
    const sig = req.headers['x-razorpay-signature'] as string | undefined;
    if (env.razorpayWebhookSecret && sig) {
      const rawBody = JSON.stringify(req.body);
      const expected = crypto
        .createHmac('sha256', env.razorpayWebhookSecret)
        .update(rawBody)
        .digest('hex');
      if (expected !== sig) {
        res.status(400).json({ error: 'Invalid webhook signature' });
        return;
      }
    }

    const event = req.body?.event;
    if (event === 'payment.captured' || event === 'order.paid') {
      const paymentEntity = req.body?.payload?.payment?.entity;
      const rzpOrderId = paymentEntity?.order_id;
      const rzpPaymentId = paymentEntity?.id;

      if (rzpOrderId && rzpPaymentId) {
        const order = await prisma.order.findUnique({
          where: { razorpayOrderId: rzpOrderId },
        });
        if (order && order.status !== 'PAID') {
          await settlePaidOrder(order.id, rzpPaymentId, sig || 'webhook');
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
});

// Buyer: purchased library & order history (includes COD / Shipped / Delivered)
router.get('/my-library', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: {
        buyerId: req.user!.userId,
        status: { in: ['PAID', 'COD_PENDING', 'SHIPPED', 'DELIVERED'] },
      },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                title: true,
                slug: true,
                thumbnailUrl: true,
                productType: true,
                version: true,
                fileName: true,
                fileSizeBytes: true,
                licenseType: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// Buyer: GST Invoice details for an order
router.get('/:id/invoice', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: {
        buyer: { select: { name: true, email: true } },
        items: {
          include: {
            product: { select: { title: true, productType: true } },
            seller: { select: { storeName: true } },
          },
        },
      },
    });
    if (!order || order.buyerId !== req.user!.userId) {
      throw new AppError('Order not found', 404);
    }

    res.json({
      invoice: {
        invoiceNumber: `INV-${order.orderNumber}`,
        orderNumber: order.orderNumber,
        issuedAt: order.createdAt,
        buyer: order.buyer,
        paymentMethod: order.paymentMethod,
        status: order.status,
        subtotalAmount: order.subtotalAmount,
        discountAmount: order.discountAmount,
        gstRatePercent: 18,
        gstAmount: order.gstAmount,
        totalAmount: order.totalAmount,
        couponCode: order.couponCode,
        shippingAddress: order.shippingAddress,
        items: order.items,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Buyer: Downloadable PDF GST Invoice
router.get('/:id/invoice/pdf', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: {
        buyer: { select: { name: true, email: true } },
        items: {
          include: {
            product: { select: { title: true, productType: true } },
            seller: { select: { storeName: true } },
          },
        },
      },
    });
    if (!order || order.buyerId !== req.user!.userId) {
      throw new AppError('Order not found', 404);
    }

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="INV-${order.orderNumber}.pdf"`
    );
    doc.pipe(res);

    doc.fontSize(20).text('DigiMarket — GST Tax Invoice', { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Invoice Number: INV-${order.orderNumber}`);
    doc.text(`Order Number: ${order.orderNumber}`);
    doc.text(`Date: ${order.createdAt.toISOString().slice(0, 10)}`);
    doc.text(`Payment Method: ${order.paymentMethod} (${order.status})`);
    doc.moveDown();
    doc.text(`Billed To: ${order.buyer.name} (${order.buyer.email})`);
    doc.moveDown();

    doc.fontSize(12).text('Items:', { underline: true });
    doc.moveDown(0.4);
    doc.fontSize(10);
    for (const item of order.items) {
      doc.text(
        `• ${item.product.title} (${item.seller.storeName}) — INR ${item.price}`
      );
    }

    doc.moveDown();
    doc.text(`Subtotal: INR ${order.subtotalAmount}`);
    doc.text(`Discount: INR ${order.discountAmount}`);
    doc.text(`Shipping Fee: INR ${order.shippingFee}`);
    doc.text(`GST (18%): INR ${order.gstAmount}`);
    doc.fontSize(12).text(`Grand Total: INR ${order.totalAmount}`);
    doc.end();
  } catch (err) {
    next(err);
  }
});

// Buyer: request signed download URL for a purchased order item
router.get('/items/:itemId/download', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const item = await prisma.orderItem.findUnique({
      where: { id: String(req.params.itemId) },
      include: { order: true, product: true },
    });
    if (!item || item.order.buyerId !== req.user!.userId || item.order.status !== 'PAID') {
      throw new AppError('Purchased item not found', 404);
    }
    if (item.product.productType !== 'DIGITAL' || !item.product.fileKey || !item.product.fileName) {
      throw new AppError('This is a physical product with no digital download', 400);
    }
    if (item.downloadCount >= item.maxDownloads) {
      throw new AppError('Maximum download limit reached for this license', 403);
    }

    await prisma.orderItem.update({
      where: { id: item.id },
      data: { downloadCount: { increment: 1 } },
    });

    const baseApiUrl = `${req.protocol}://${req.get('host')}`;
    const downloadUrl = await getSignedDownloadUrl(
      item.product.fileKey,
      item.product.fileName,
      baseApiUrl,
      item.id
    );

    res.json({
      downloadUrl,
      fileName: item.product.fileName,
      licenseKey: item.licenseKey,
      remainingDownloads: item.maxDownloads - (item.downloadCount + 1),
    });
  } catch (err) {
    next(err);
  }
});

// Local disk signed file download endpoint
router.get('/download-file', async (req: Request, res: Response, next) => {
  try {
    const itemId = String(req.query.itemId || '');
    const exp = Number(req.query.exp || 0);
    const sig = String(req.query.sig || '');

    const item = await prisma.orderItem.findUnique({
      where: { id: itemId },
      include: { product: true },
    });
    if (
      !item ||
      !item.product.fileKey ||
      !item.product.fileName ||
      !verifyLocalDownloadSignature(itemId, item.product.fileKey, exp, sig)
    ) {
      throw new AppError('Invalid or expired download link', 403);
    }

    const filePath = path.join(ensureLocalUploadDir(), item.product.fileKey);
    res.download(filePath, item.product.fileName);
  } catch (err) {
    next(err);
  }
});

export default router;
