import { Router, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { SUBSCRIPTION_PLANS } from '../utils/planAccess';

const router = Router();

const razorpay =
  env.razorpayKeyId && env.razorpayKeySecret
    ? new Razorpay({
        key_id: env.razorpayKeyId,
        key_secret: env.razorpayKeySecret,
      })
    : null;

const sellerPlanEnum = z.enum([
  'FREE',
  'STARTER_499',
  'GROWTH_699',
  'PRO_999',
  'ENTERPRISE_1999',
]);

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  becomeSeller: z.boolean().optional(),
  storeName: z.string().min(2).max(80).optional(),
  referralCode: z.string().optional(),
  plan: sellerPlanEnum.optional(),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') +
    '-' +
    Math.random().toString(36).slice(2, 6)
  );
}

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const selectedPlan = data.becomeSeller ? data.plan || 'FREE' : undefined;
    const isPaidSellerSignup = Boolean(
      data.becomeSeller && selectedPlan && selectedPlan !== 'FREE'
    );

    const existing = await prisma.user.findUnique({
      where: { email: data.email },
      include: { sellerProfile: true },
    });

    if (existing) {
      // Allow an unactivated seller who abandoned payment to resume checkout
      if (
        !existing.isActive &&
        existing.role === 'SELLER' &&
        isPaidSellerSignup &&
        selectedPlan &&
        selectedPlan !== 'FREE' &&
        existing.sellerProfile
      ) {
        const passwordMatches = await bcrypt.compare(data.password, existing.passwordHash);
        if (!passwordMatches) {
          throw new AppError('Email already registered', 409);
        }
        const selected = SUBSCRIPTION_PLANS[selectedPlan];
        const effectivePrice =
          data.billingCycle === 'YEARLY' ? selected.yearlyPrice : selected.price;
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
            sellerId: existing.sellerProfile.id,
            plan: selectedPlan,
            amount: effectivePrice,
            razorpayOrderId,
          },
        });

        res.status(201).json({
          requiresPayment: true,
          subscription,
          razorpay: {
            keyId: env.razorpayKeyId,
            orderId: razorpayOrderId,
            amount: amountInPaise,
            currency: 'INR',
          },
        });
        return;
      }

      throw new AppError('Email already registered', 409);
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const role = data.becomeSeller ? 'SELLER' : 'USER';

    let referredById: string | null = null;
    if (data.referralCode?.trim()) {
      const referrer = await prisma.user.findUnique({
        where: { referralCode: data.referralCode.trim().toUpperCase() },
      });
      if (referrer) {
        referredById = referrer.id;
        await prisma.user.update({
          where: { id: referrer.id },
          data: { loyaltyPoints: { increment: 50 } },
        });
      }
    }

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        role,
        isActive: !isPaidSellerSignup,
        referralCode: `DM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        referredById,
        ...(data.becomeSeller
          ? {
              sellerProfile: {
                create: {
                  storeName: data.storeName || `${data.name}'s Store`,
                  slug: slugify(data.storeName || data.name),
                },
              },
            }
          : {}),
      },
      include: { sellerProfile: true },
    });

    if (isPaidSellerSignup && selectedPlan && selectedPlan !== 'FREE' && user.sellerProfile) {
      const selected = SUBSCRIPTION_PLANS[selectedPlan];
      const effectivePrice =
        data.billingCycle === 'YEARLY' ? selected.yearlyPrice : selected.price;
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
          sellerId: user.sellerProfile.id,
          plan: selectedPlan,
          amount: effectivePrice,
          razorpayOrderId,
        },
      });

      res.status(201).json({
        requiresPayment: true,
        subscription,
        razorpay: {
          keyId: env.razorpayKeyId,
          orderId: razorpayOrderId,
          amount: amountInPaise,
          currency: 'INR',
        },
      });
      return;
    }

    const payload = { userId: user.id, role: user.role };
    res.status(201).json({
      accessToken: signAccessToken(payload),
      refreshToken: signRefreshToken(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        sellerProfile: user.sellerProfile,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Verify seller signup subscription payment and automatically activate seller credentials
router.post('/seller-signup/verify', async (req, res, next) => {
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
      include: { seller: { include: { user: true } } },
    });
    if (!sub || sub.razorpayOrderId !== razorpayOrderId) {
      throw new AppError('Subscription order not found', 404);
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
      SUBSCRIPTION_PLANS.STARTER_499;
    const isYearlyAmount =
      Number(sub.amount) >= planInfo.yearlyPrice && planInfo.yearlyPrice > planInfo.price;
    const durationDays = isYearlyAmount ? 365 : planInfo.durationDays;
    const now = new Date();
    const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const [, updatedSeller, activatedUser] = await prisma.$transaction([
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
      prisma.user.update({
        where: { id: sub.seller.userId },
        data: { isActive: true },
      }),
    ]);

    const payload = { userId: activatedUser.id, role: activatedUser.role };
    res.json({
      accessToken: signAccessToken(payload),
      refreshToken: signRefreshToken(payload),
      user: {
        id: activatedUser.id,
        name: activatedUser.name,
        email: activatedUser.email,
        role: activatedUser.role,
        sellerProfile: updatedSeller,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: { sellerProfile: true },
    });
    if (!user) throw new AppError('Invalid credentials', 401);
    if (!user.isActive) {
      if (user.role === 'SELLER') {
        throw new AppError(
          'Seller account is inactive until subscription payment is completed. Please finish your plan payment on signup.',
          403
        );
      }
      throw new AppError('Invalid credentials', 401);
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) throw new AppError('Invalid credentials', 401);

    const payload = { userId: user.id, role: user.role };
    res.json({
      accessToken: signAccessToken(payload),
      refreshToken: signRefreshToken(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        sellerProfile: user.sellerProfile,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Google OAuth login / registration via Google ID Token
router.post('/google', async (req, res, next) => {
  try {
    const { idToken, becomeSeller, storeName } = z
      .object({
        idToken: z.string().min(10),
        becomeSeller: z.boolean().optional(),
        storeName: z.string().min(2).max(80).optional(),
      })
      .parse(req.body);

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!verifyRes.ok) {
      throw new AppError('Invalid Google ID token', 401);
    }

    const googleInfo = (await verifyRes.json()) as {
      aud?: string;
      email?: string;
      email_verified?: string;
      name?: string;
      picture?: string;
    };

    if (env.googleClientId && googleInfo.aud !== env.googleClientId) {
      throw new AppError('Google token audience mismatch', 401);
    }
    if (!googleInfo.email || googleInfo.email_verified !== 'true') {
      throw new AppError('Verified Google email is required', 401);
    }

    let user = await prisma.user.findUnique({
      where: { email: googleInfo.email },
      include: { sellerProfile: true },
    });

    if (!user) {
      const randomPass = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
      const role = becomeSeller ? 'SELLER' : 'USER';
      const displayName = googleInfo.name || googleInfo.email.split('@')[0];

      user = await prisma.user.create({
        data: {
          name: displayName,
          email: googleInfo.email,
          passwordHash: randomPass,
          avatarUrl: googleInfo.picture || null,
          role,
          ...(becomeSeller
            ? {
                sellerProfile: {
                  create: {
                    storeName: storeName || `${displayName}'s Store`,
                    slug: slugify(storeName || displayName),
                  },
                },
              }
            : {}),
        },
        include: { sellerProfile: true },
      });
    } else if (!user.isActive) {
      if (user.role === 'SELLER') {
        throw new AppError(
          'Seller account is inactive until subscription payment is completed.',
          403
        );
      }
      throw new AppError('Account is disabled', 403);
    }

    const payload = { userId: user.id, role: user.role };
    res.json({
      accessToken: signAccessToken(payload),
      refreshToken: signRefreshToken(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        sellerProfile: user.sellerProfile,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    const decoded = verifyRefreshToken(refreshToken);
    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user || !user.isActive) throw new AppError('User not found', 401);

    const payload = { userId: user.id, role: user.role };
    res.json({
      accessToken: signAccessToken(payload),
      refreshToken: signRefreshToken(payload),
    });
  } catch {
    next(new AppError('Invalid refresh token', 401));
  }
});

router.get('/me', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        createdAt: true,
        sellerProfile: true,
      },
    });
    if (!user) throw new AppError('User not found', 404);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

// Update customer profile (name, avatarUrl)
router.patch('/profile', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2).max(80).optional(),
        avatarUrl: z.string().url().optional().or(z.literal('')),
      })
      .parse(req.body);

    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl || null } : {}),
      },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post('/become-seller', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { storeName, bio } = z
      .object({
        storeName: z.string().min(2).max(80),
        bio: z.string().max(500).optional(),
      })
      .parse(req.body);

    const existing = await prisma.sellerProfile.findUnique({
      where: { userId: req.user!.userId },
    });
    if (existing) throw new AppError('Seller profile already exists', 400);

    const [updatedUser, sellerProfile] = await prisma.$transaction([
      prisma.user.update({
        where: { id: req.user!.userId },
        data: { role: req.user!.role === 'ADMIN' ? 'ADMIN' : 'SELLER' },
      }),
      prisma.sellerProfile.create({
        data: {
          userId: req.user!.userId,
          storeName,
          slug: slugify(storeName),
          bio,
        },
      }),
    ]);

    const payload = { userId: updatedUser.id, role: updatedUser.role };
    res.json({
      accessToken: signAccessToken(payload),
      sellerProfile,
    });
  } catch (err) {
    next(err);
  }
});

// Send 6-digit OTP to email (and optional SMS via MSG91 when configured)
router.post('/send-otp', async (req, res, next) => {
  try {
    const { email, phone } = z
      .object({ email: z.string().email(), phone: z.string().optional() })
      .parse(req.body);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.otpCode.create({
      data: { email, code, expiresAt },
    });

    let channel: 'email' | 'sms' | 'dev' = 'dev';
    if (phone && process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID) {
      await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        headers: {
          authkey: process.env.MSG91_AUTH_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: process.env.MSG91_TEMPLATE_ID,
          mobile: phone,
          otp: code,
        }),
      });
      channel = 'sms';
    } else if (process.env.RESEND_API_KEY) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'DigiMarket <noreply@digimarket.store>',
          to: [email],
          subject: 'Your DigiMarket Verification OTP',
          text: `Your 6-digit OTP is: ${code} (valid for 10 minutes).`,
        }),
      });
      channel = 'email';
    }

    res.json({
      sent: true,
      channel,
      ...(env.nodeEnv !== 'production' ? { devOtpPreview: code } : {}),
    });
  } catch (err) {
    next(err);
  }
});

// Verify 6-digit OTP
router.post('/verify-otp', async (req, res, next) => {
  try {
    const { email, code } = z
      .object({ email: z.string().email(), code: z.string().length(6) })
      .parse(req.body);

    const record = await prisma.otpCode.findFirst({
      where: { email, code, used: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) throw new AppError('Invalid or expired OTP', 400);

    await prisma.otpCode.update({ where: { id: record.id }, data: { used: true } });
    await prisma.user.updateMany({ where: { email }, data: { emailVerified: true } });

    res.json({ verified: true });
  } catch (err) {
    next(err);
  }
});

// Get user referral code & loyalty points
router.get('/referral', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    let user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, referralCode: true, loyaltyPoints: true, emailVerified: true },
    });
    if (!user) throw new AppError('User not found', 404);

    if (!user.referralCode) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { referralCode: `DM-${crypto.randomBytes(3).toString('hex').toUpperCase()}` },
        select: { id: true, referralCode: true, loyaltyPoints: true, emailVerified: true },
      });
    }

    const referralsCount = await prisma.user.count({
      where: { referredById: user.id },
    });

    res.json({
      referralCode: user.referralCode,
      loyaltyPoints: user.loyaltyPoints,
      emailVerified: user.emailVerified,
      referralsCount,
    });
  } catch (err) {
    next(err);
  }
});

// Activate Customer Membership Plan (PRO / VIP)
router.post('/membership', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { plan } = z.object({ plan: z.enum(['PRO', 'VIP']) }).parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: { membershipPlan: plan },
      select: { id: true, name: true, email: true, membershipPlan: true },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
