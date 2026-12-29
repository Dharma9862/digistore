import { Router, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { saveProductFile } from '../utils/storage';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
});

const productBodySchema = z.object({
  title: z.string().min(3).max(150),
  shortDescription: z.string().min(10).max(300),
  description: z.string().min(20),
  price: z.coerce.number().min(0),
  compareAtPrice: z.coerce.number().min(0).optional(),
  categoryId: z.string().optional(),
  thumbnailUrl: z.string().url(),
  demoUrl: z.string().url().optional().or(z.literal('')),
  version: z.string().default('1.0.0'),
  changelog: z.string().optional(),
  licenseType: z.enum(['PERSONAL', 'COMMERCIAL', 'EXTENDED']).default('PERSONAL'),
  productType: z.enum(['DIGITAL', 'PHYSICAL']).default('DIGITAL'),
  stockQuantity: z.coerce.number().int().min(0).optional(),
  lowStockAlertAt: z.coerce.number().int().min(0).optional(),
  barcode: z.string().max(80).optional(),
  weightGrams: z.coerce.number().int().min(0).optional(),
  dimensions: z.string().max(80).optional(),
  wholesaleMinQty: z.coerce.number().int().min(2).optional(),
  wholesalePrice: z.coerce.number().min(0).optional(),
  videoUrl: z.string().url().optional().or(z.literal('')),
  isBundle: z.coerce.boolean().optional(),
  shippingInfo: z.string().max(1000).optional(),
  variantsJson: z.string().optional(),
});

function createSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
    '-' +
    Math.random().toString(36).slice(2, 6)
  );
}

// Public: list approved categories
router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { status: 'APPROVED' },
      orderBy: { name: 'asc' },
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

// Public: list approved products with advanced filters & sorting
router.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const featured = req.query.featured === 'true';
    const productType: 'DIGITAL' | 'PHYSICAL' | undefined =
      req.query.type === 'DIGITAL' || req.query.type === 'PHYSICAL'
        ? (req.query.type as 'DIGITAL' | 'PHYSICAL')
        : undefined;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));

    const where = {
      status: 'APPROVED' as const,
      ...(featured ? { isFeatured: true } : {}),
      ...(productType ? { productType } : {}),
      ...(category ? { category: { slug: category } } : {}),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? {
            price: {
              ...(minPrice !== undefined ? { gte: minPrice } : {}),
              ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
            },
          }
        : {}),
      ...(minRating !== undefined ? { ratingAvg: { gte: minRating } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { shortDescription: { contains: q } },
            ],
          }
        : {}),
    };

    const orderBy =
      sort === 'price_asc'
        ? [{ price: 'asc' as const }]
        : sort === 'price_desc'
          ? [{ price: 'desc' as const }]
          : sort === 'top_rated'
            ? [{ ratingAvg: 'desc' as const }]
            : sort === 'popular'
              ? [{ downloadsCount: 'desc' as const }]
              : [
                  { isSponsored: 'desc' as const },
                  { isFeatured: 'desc' as const },
                  { createdAt: 'desc' as const },
                ];

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: true,
          seller: {
            select: {
              id: true,
              storeName: true,
              slug: true,
              isPlatformOwner: true,
              isVerified: true,
            },
          },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      products,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

// Seller: list own products
router.get(
  '/seller/mine',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const seller = await prisma.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });
      if (!seller) throw new AppError('Seller profile not found', 404);

      const products = await prisma.product.findMany({
        where: { sellerId: seller.id },
        include: { category: true },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ products });
    } catch (err) {
      next(err);
    }
  }
);

// Public: compare up to 4 products side-by-side
router.get('/compare', async (req, res, next) => {
  try {
    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    if (ids.length === 0) {
      res.json({ products: [] });
      return;
    }

    const products = await prisma.product.findMany({
      where: { id: { in: ids }, status: 'APPROVED' },
      include: {
        category: true,
        seller: { select: { storeName: true, isVerified: true } },
      },
    });
    res.json({ products });
  } catch (err) {
    next(err);
  }
});

// Follow / unfollow a seller store
router.post('/store/:slug/follow', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { slug: String(req.params.slug) },
    });
    if (!seller) throw new AppError('Store not found', 404);

    const existing = await prisma.sellerFollow.findUnique({
      where: { userId_sellerId: { userId: req.user!.userId, sellerId: seller.id } },
    });

    if (existing) {
      await prisma.sellerFollow.delete({ where: { id: existing.id } });
      res.json({ following: false });
      return;
    }

    await prisma.sellerFollow.create({
      data: { userId: req.user!.userId, sellerId: seller.id },
    });
    res.json({ following: true });
  } catch (err) {
    next(err);
  }
});

// Public: get seller storefront by slug
router.get('/store/:slug', async (req, res, next) => {
  try {
    const seller = await prisma.sellerProfile.findUnique({
      where: { slug: String(req.params.slug) },
      select: {
        id: true,
        storeName: true,
        slug: true,
        bio: true,
        logoUrl: true,
        bannerUrl: true,
        isPlatformOwner: true,
        isVerified: true,
        products: {
          where: { status: 'APPROVED' },
          include: { category: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!seller) throw new AppError('Store not found', 404);
    res.json({ seller });
  } catch (err) {
    next(err);
  }
});

// Public: get single product by slug
// Direct redirect to verified seller's WhatsApp Helpline without exposing phone number
router.get('/:slug/whatsapp', async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { slug: String(req.params.slug) },
      select: {
        title: true,
        status: true,
        seller: {
          select: {
            isVerified: true,
            isPlatformOwner: true,
            whatsappHelpline: true,
          },
        },
      },
    });
    if (!product || product.status !== 'APPROVED') {
      throw new AppError('Product not found', 404);
    }
    const isVerified = product.seller.isVerified || product.seller.isPlatformOwner;
    const digits = (product.seller.whatsappHelpline || '').replace(/[^0-9]/g, '');
    if (!isVerified || !digits) {
      throw new AppError('WhatsApp Helpline is not available for this seller', 404);
    }

    const text = encodeURIComponent(
      `Hi, I am interested in "${product.title}" on DigiMarket. Can you help me?`
    );
    res.redirect(302, `https://wa.me/${digits}?text=${text}`);
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { slug: String(req.params.slug) },
      include: {
        category: true,
        variants: true,
        seller: {
          select: {
            id: true,
            storeName: true,
            slug: true,
            bio: true,
            isPlatformOwner: true,
            isVerified: true,
            whatsappHelpline: true,
          },
        },
        reviews: {
          include: { user: { select: { id: true, name: true, avatarUrl: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!product || product.status !== 'APPROVED') {
      throw new AppError('Product not found', 404);
    }
    const hasWhatsappHelpline = Boolean(
      product.seller.whatsappHelpline &&
        (product.seller.isVerified || product.seller.isPlatformOwner)
    );
    const { whatsappHelpline: _hiddenNumber, ...safeSeller } = product.seller;
    void _hiddenNumber;
    res.json({
      product: {
        ...product,
        seller: {
          ...safeSeller,
          hasWhatsappHelpline,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// Seller: create & upload digital or physical product (supports multiple files)
router.post(
  '/',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'extraFiles', maxCount: 5 },
  ]),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const seller = await prisma.sellerProfile.findUnique({
        where: { userId: req.user!.userId },
      });
      if (!seller) throw new AppError('Create a seller profile first', 400);

      const data = productBodySchema.parse(req.body);

      if (data.categoryId) {
        const cat = await prisma.category.findUnique({ where: { id: data.categoryId } });
        if (!cat || cat.status !== 'APPROVED') {
          throw new AppError(
            'Selected category is not approved yet by the platform owner.',
            400
          );
        }
      }

      const filesMap = (req.files || {}) as Record<string, Express.Multer.File[]>;
      const primaryFile = filesMap.file?.[0];
      const extraFilesList = filesMap.extraFiles || [];

      if (data.productType === 'PHYSICAL') {
        const hasActiveSub =
          seller.isPlatformOwner ||
          (seller.physicalSubscriptionActive &&
            seller.physicalSubscriptionEndsAt !== null &&
            seller.physicalSubscriptionEndsAt > new Date());
        if (!hasActiveSub) {
          throw new AppError(
            'An active Physical Seller Subscription is required to list physical products.',
            403
          );
        }
      } else if (!primaryFile) {
        throw new AppError('Digital product file is required for DIGITAL products', 400);
      }

      let fileKey: string | null = null;
      let fileName: string | null = null;
      let fileSizeBytes = 0;

      if (primaryFile) {
        const saved = await saveProductFile(
          primaryFile.buffer,
          primaryFile.originalname,
          primaryFile.mimetype
        );
        fileKey = saved.fileKey;
        fileName = primaryFile.originalname;
        fileSizeBytes = saved.fileSizeBytes;
      }

      const additionalFiles: Array<{ fileKey: string; fileName: string; fileSizeBytes: number }> =
        [];
      for (const ef of extraFilesList) {
        const savedExtra = await saveProductFile(ef.buffer, ef.originalname, ef.mimetype);
        additionalFiles.push({
          fileKey: savedExtra.fileKey,
          fileName: ef.originalname,
          fileSizeBytes: savedExtra.fileSizeBytes,
        });
      }

      // Platform owner's products are auto-approved; other sellers go to PENDING review
      const status = seller.isPlatformOwner || req.user!.role === 'ADMIN' ? 'APPROVED' : 'PENDING';

      let parsedVariants: Array<{
        sku?: string;
        size?: string;
        color?: string;
        priceOverride?: number;
        stockQuantity?: number;
      }> = [];
      if (data.productType === 'PHYSICAL' && data.variantsJson) {
        try {
          parsedVariants = JSON.parse(data.variantsJson);
        } catch {
          throw new AppError('Invalid variantsJson format', 400);
        }
      }

      const product = await prisma.product.create({
        data: {
          sellerId: seller.id,
          categoryId: data.categoryId || null,
          title: data.title,
          slug: createSlug(data.title),
          shortDescription: data.shortDescription,
          description: data.description,
          price: data.price,
          compareAtPrice: data.compareAtPrice,
          thumbnailUrl: data.thumbnailUrl,
          demoUrl: data.demoUrl || null,
          productType: data.productType,
          fileKey,
          fileName,
          fileSizeBytes,
          additionalFiles: additionalFiles.length > 0 ? additionalFiles : undefined,
          stockQuantity: data.productType === 'PHYSICAL' ? (data.stockQuantity ?? 10) : null,
          lowStockAlertAt: data.lowStockAlertAt ?? 5,
          barcode: data.barcode || null,
          weightGrams: data.weightGrams ?? null,
          dimensions: data.dimensions || null,
          wholesaleMinQty: data.wholesaleMinQty ?? null,
          wholesalePrice: data.wholesalePrice ?? null,
          videoUrl: data.videoUrl || null,
          isBundle: Boolean(data.isBundle),
          shippingInfo: data.productType === 'PHYSICAL' ? data.shippingInfo || null : null,
          version: data.version,
          changelog: data.changelog,
          licenseType: data.licenseType,
          status,
          ...(parsedVariants.length > 0
            ? {
                variants: {
                  create: parsedVariants.map((v) => ({
                    sku: v.sku || null,
                    size: v.size || null,
                    color: v.color || null,
                    priceOverride: v.priceOverride ?? null,
                    stockQuantity: v.stockQuantity ?? 0,
                  })),
                },
              }
            : {}),
        },
        include: { variants: true },
      });

      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  }
);

// Buyer: leave review on purchased product
router.post('/:id/reviews', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { rating, comment } = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(1000).optional(),
      })
      .parse(req.body);

    const productId = String(req.params.id);
    const hasPurchased = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: { buyerId: req.user!.userId, status: 'PAID' },
      },
    });
    if (!hasPurchased) throw new AppError('Purchase this product before reviewing', 403);

    const review = await prisma.review.upsert({
      where: {
        productId_userId: { productId, userId: req.user!.userId },
      },
      create: {
        productId,
        userId: req.user!.userId,
        rating,
        comment,
      },
      update: { rating, comment },
    });

    const stats = await prisma.review.aggregate({
      where: { productId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await prisma.product.update({
      where: { id: productId },
      data: {
        ratingAvg: stats._avg.rating || 0,
        ratingCount: stats._count.rating,
      },
    });

    res.json({ review });
  } catch (err) {
    next(err);
  }
});

// Report product for copyright / policy violation
router.post('/:id/report-copyright', async (req, res, next) => {
  try {
    const { reporterEmail, reason } = z
      .object({
        reporterEmail: z.string().email(),
        reason: z.string().min(10).max(1000),
      })
      .parse(req.body);

    const report = await prisma.copyrightReport.create({
      data: {
        productId: String(req.params.id),
        reporterEmail,
        reason,
      },
    });
    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
});

export default router;
