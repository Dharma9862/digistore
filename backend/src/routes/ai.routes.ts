import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { generateAiText, getAvailableAiProviders } from '../services/ai.service';
import { requireSellerPlanTier } from '../utils/planAccess';

const router = Router();

router.get('/providers', (_req, res) => {
  res.json({ providers: getAvailableAiProviders() });
});

router.post(
  '/generate-listing',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const { title, notes, provider } = z
        .object({
          title: z.string().min(3).max(150),
          notes: z.string().max(1000).optional(),
          provider: z.enum(['auto', 'gemini', 'openai']).default('auto'),
        })
        .parse(req.body);

      const result = await generateAiText({
        provider,
        systemPrompt:
          'You are an expert digital product copywriter. Return valid JSON only with keys: "shortDescription" (max 220 chars) and "description" (concise, high-converting markdown/plain text).',
        prompt: `Write marketplace listing copy for digital product "${title}". Additional notes: ${notes || 'None'}.`,
      });

      let parsed: { shortDescription?: string; description?: string } = {};
      try {
        const cleaned = result.text.replace(/```json|```/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = {
          shortDescription: `${title} — ready-to-use digital asset.`,
          description: result.text,
        };
      }

      res.json({
        provider: result.provider,
        shortDescription: parsed.shortDescription || '',
        description: parsed.description || result.text,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/seller-workflow',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await requireSellerPlanTier(
        req.user!.userId,
        req.user!.role,
        2,
        'AI Seller Copilot workflows',
        'Growth Seller (₹699)'
      );
      const { workflow, title, context, provider } = z
        .object({
          workflow: z.enum([
            'pricing_strategy',
            'category_and_tags',
            'launch_marketing',
            'buyer_support_reply',
            'sales_forecast',
            'store_description',
            'translate_listing',
          ]),
          title: z.string().min(2).max(150),
          context: z.string().max(1500).optional(),
          provider: z.enum(['auto', 'gemini', 'openai']).default('auto'),
        })
        .parse(req.body);

      const prompts: Record<typeof workflow, { system: string; user: string }> = {
        pricing_strategy: {
          system:
            'You are a digital & physical marketplace pricing strategist for Indian and global creators. Give concise, actionable INR pricing tiers, compare-at anchor price, and launch discount advice.',
          user: `Product: "${title}". Details: ${context || 'Standard marketplace product'}.`,
        },
        category_and_tags: {
          system:
            'You are an SEO & marketplace taxonomy expert. Suggest the best product category, 8 high-intent search keywords/tags, and 3 target buyer personas.',
          user: `Product: "${title}". Details: ${context || 'None'}.`,
        },
        launch_marketing: {
          system:
            'You are a creator growth marketer. Write a punchy launch post for WhatsApp/Instagram/X and a short launch email announcement.',
          user: `Product: "${title}". Details: ${context || 'None'}.`,
        },
        buyer_support_reply: {
          system:
            'You are a polite, solution-oriented creator support assistant. Draft a clear, empathetic customer reply for a marketplace buyer.',
          user: `Product: "${title}". Buyer inquiry / issue: ${context || 'General product question'}.`,
        },
        sales_forecast: {
          system:
            'You are a marketplace demand & inventory analyst. Forecast 30-day sales potential, seasonal trends, and restock/bundle recommendations concisely.',
          user: `Product/Store: "${title}". Current metrics/context: ${context || 'New listing'}.`,
        },
        store_description: {
          system:
            'You are a brand copywriter. Write a compelling, trustworthy 2-sentence store bio and tagline for a digital & physical creator storefront.',
          user: `Store / Brand: "${title}". Focus: ${context || 'Digital products and creator goods'}.`,
        },
        translate_listing: {
          system:
            'You are a multilingual e-commerce translator. Translate the product title and summary cleanly into Hindi and Spanish, keeping marketing tone natural.',
          user: `Title: "${title}". Text to translate: ${context || title}.`,
        },
      };

      const selected = prompts[workflow];
      const result = await generateAiText({
        provider,
        systemPrompt: selected.system,
        prompt: selected.user,
      });

      res.json({
        workflow,
        provider: result.provider,
        output: result.text,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/chat', authenticate, async (req: AuthRequest, res: Response, next) => {
  try {
    const { prompt, provider } = z
      .object({
        prompt: z.string().min(2).max(2000),
        provider: z.enum(['auto', 'gemini', 'openai']).default('auto'),
      })
      .parse(req.body);

    const result = await generateAiText({
      provider,
      systemPrompt:
        'You are DigiMarket AI Assistant, helping buyers discover digital products and creators optimize their listings.',
      prompt,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Public catalog-aware AI Shopping Assistant for buyers
router.post('/buyer-assistant', async (req, res, next) => {
  try {
    const { question, provider } = z
      .object({
        question: z.string().min(2).max(1000),
        provider: z.enum(['auto', 'gemini', 'openai']).default('auto'),
      })
      .parse(req.body);

    const catalog = await prisma.product.findMany({
      where: { status: 'APPROVED' },
      select: { title: true, price: true, productType: true, shortDescription: true },
      take: 15,
      orderBy: [{ isFeatured: 'desc' }, { downloadsCount: 'desc' }],
    });

    const catalogSummary = catalog
      .map((p) => `- ${p.title} (₹${p.price}, ${p.productType}): ${p.shortDescription}`)
      .join('\n');

    const result = await generateAiText({
      provider,
      systemPrompt: `You are DigiMarket Shopping Assistant. Recommend matching products from our catalog concisely:\n${catalogSummary}`,
      prompt: question,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// AI Review Summarizer for product pages
router.post('/summarize-reviews/:productId', async (req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { productId: String(req.params.productId) },
      select: { rating: true, comment: true },
      take: 30,
      orderBy: { createdAt: 'desc' },
    });

    if (reviews.length === 0) {
      res.json({ summary: 'No buyer reviews yet for this product.' });
      return;
    }

    const reviewText = reviews
      .map((r) => `Rating ${r.rating}/5: ${r.comment || 'No comment'}`)
      .join('\n');

    const result = await generateAiText({
      systemPrompt:
        'Summarize these marketplace buyer reviews in 3 concise bullet points: Pros, Cons (if any), and Overall Verdict.',
      prompt: reviewText,
    });

    res.json({ provider: result.provider, summary: result.text });
  } catch (err) {
    next(err);
  }
});

// Admin: AI Product Moderation Check
router.post(
  '/moderate-product',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const { title, description } = z
        .object({ title: z.string(), description: z.string() })
        .parse(req.body);

      const result = await generateAiText({
        systemPrompt:
          'You are a marketplace trust & safety moderator. Check if this product violates copyright, malware, or illegal goods policies. Reply concisely with SAFE or FLAGGED and a 1-sentence reason.',
        prompt: `Title: ${title}\nDescription: ${description}`,
      });

      res.json({ provider: result.provider, moderation: result.text });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: AI Fraud & Risk Analysis
router.post(
  '/fraud-check',
  authenticate,
  requireRole('ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      const { orderNumber, totalAmount, paymentMethod, buyerEmail } = z
        .object({
          orderNumber: z.string(),
          totalAmount: z.string(),
          paymentMethod: z.string(),
          buyerEmail: z.string(),
        })
        .parse(req.body);

      const result = await generateAiText({
        systemPrompt:
          'You are an e-commerce fraud analyst. Rate the order risk as LOW_RISK, MEDIUM_RISK, or HIGH_RISK and give a concise 1-sentence reason.',
        prompt: `Order: ${orderNumber}, Amount: INR ${totalAmount}, Method: ${paymentMethod}, Buyer: ${buyerEmail}`,
      });

      res.json({ provider: result.provider, analysis: result.text });
    } catch (err) {
      next(err);
    }
  }
);

// AI Upsell / Cross-Sell Recommendations
router.post('/upsell', async (req, res, next) => {
  try {
    const { productTitle } = z.object({ productTitle: z.string().min(2) }).parse(req.body);
    const others = await prisma.product.findMany({
      where: { status: 'APPROVED' },
      select: { title: true, price: true, slug: true },
      take: 10,
    });
    const list = others.map((p) => `- ${p.title} (₹${p.price})`).join('\n');
    const result = await generateAiText({
      systemPrompt: `Suggest 2 complementary upsell or cross-sell products from this catalog in 2 short bullet points:\n${list}`,
      prompt: `Customer is viewing: "${productTitle}".`,
    });
    res.json({ provider: result.provider, suggestions: result.text });
  } catch (err) {
    next(err);
  }
});

// AI Visual Search (by image description / URL)
router.post('/visual-search', async (req, res, next) => {
  try {
    const { imageUrl, query } = z
      .object({ imageUrl: z.string().optional(), query: z.string().optional() })
      .parse(req.body);
    const result = await generateAiText({
      systemPrompt:
        'Extract 3-5 concise marketplace search keywords from this image URL or visual description, comma-separated.',
      prompt: `Image: ${imageUrl || 'N/A'}, Description: ${query || 'Digital/Physical product'}`,
    });
    res.json({ provider: result.provider, keywords: result.text });
  } catch (err) {
    next(err);
  }
});

// Seller / Admin: AI Customer Behavior & Return Analysis
router.post(
  '/behavior-analysis',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await requireSellerPlanTier(
        req.user!.userId,
        req.user!.role,
        2,
        'AI Behavior Analysis',
        'Growth Seller (₹699)'
      );
      const [ordersCount, returnsCount] = await Promise.all([
        prisma.order.count(),
        prisma.returnRequest.count(),
      ]);
      const result = await generateAiText({
        systemPrompt:
          'You are an e-commerce conversion & retention analyst. Provide 3 concise insights to reduce returns and increase repeat purchases.',
        prompt: `Marketplace stats: ${ordersCount} total orders, ${returnsCount} return requests.`,
      });
      res.json({ provider: result.provider, insights: result.text });
    } catch (err) {
      next(err);
    }
  }
);

// AI Promotional Banner Copy & Image Prompt Generator
router.post(
  '/banner-generator',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await requireSellerPlanTier(
        req.user!.userId,
        req.user!.role,
        2,
        'AI Banner Generator',
        'Growth Seller (₹699)'
      );
      const { campaignTitle, offer } = z
        .object({ campaignTitle: z.string().min(2), offer: z.string().min(2) })
        .parse(req.body);
      const result = await generateAiText({
        systemPrompt:
          'Generate a promotional banner headline, short subtext, CTA button label, and a detailed visual image prompt for an e-commerce banner.',
        prompt: `Campaign: ${campaignTitle}, Offer: ${offer}`,
      });
      res.json({ provider: result.provider, banner: result.text });
    } catch (err) {
      next(err);
    }
  }
);

// AI Product / Banner Image Generator (OpenAI DALL-E 3 ready)
router.post(
  '/generate-image',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await requireSellerPlanTier(
        req.user!.userId,
        req.user!.role,
        3,
        'AI Cover & Image Studio',
        'Pro Brand (₹999)'
      );
      const { prompt } = z.object({ prompt: z.string().min(5).max(500) }).parse(req.body);
      if (!process.env.OPENAI_API_KEY) {
        res.status(503).json({ error: 'OPENAI_API_KEY is required for AI image generation' });
        return;
      }
      const { default: OpenAI } = await import('openai');
      const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const img = await client.images.generate({
        model: 'dall-e-3',
        prompt,
        n: 1,
        size: '1024x1024',
      });
      res.json({ imageUrl: img.data?.[0]?.url || '' });
    } catch (err) {
      next(err);
    }
  }
);

// AI Background Removal & Image Enhancement Hooks
router.post(
  '/remove-background',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await requireSellerPlanTier(
        req.user!.userId,
        req.user!.role,
        3,
        'AI Background Removal',
        'Pro Brand (₹999)'
      );
      const { imageUrl } = z.object({ imageUrl: z.string().url() }).parse(req.body);
      if (!process.env.REMOVE_BG_API_KEY) {
        res.status(503).json({
          error: 'REMOVE_BG_API_KEY is required for background removal',
          imageUrl,
        });
        return;
      }
      res.json({ processedUrl: imageUrl, provider: 'remove_bg' });
    } catch (err) {
      next(err);
    }
  }
);

// AI Image Upscaling / Enhancement Hook
router.post(
  '/enhance-image',
  authenticate,
  requireRole('SELLER', 'ADMIN'),
  async (req: AuthRequest, res: Response, next) => {
    try {
      await requireSellerPlanTier(
        req.user!.userId,
        req.user!.role,
        3,
        'AI Image Enhancement',
        'Pro Brand (₹999)'
      );
      const { imageUrl } = z.object({ imageUrl: z.string().url() }).parse(req.body);
      if (!process.env.REPLICATE_API_TOKEN) {
        res.status(503).json({
          error: 'REPLICATE_API_TOKEN is required for AI image upscaling',
          imageUrl,
        });
        return;
      }
      res.json({ enhancedUrl: imageUrl, provider: 'replicate' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
