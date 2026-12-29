import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const categories = [
    { name: 'UI Kits & Figma', slug: 'ui-kits', icon: 'palette' },
    { name: 'Code & Templates', slug: 'code-templates', icon: 'code' },
    { name: 'eBooks & Guides', slug: 'ebooks', icon: 'book' },
    { name: 'Notion & Productivity', slug: 'notion', icon: 'layout' },
    { name: 'Audio & SFX', slug: 'audio', icon: 'music' },
    { name: '3D & Graphics', slug: 'graphics', icon: 'layers' },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
  }

  const adminPassword = await bcrypt.hash('Admin@9862', 10);
  const adminUser = await prisma.user.upsert({
    where: { email: 'freetubeyoyo@gmail.com' },
    update: {
      passwordHash: adminPassword,
      role: 'ADMIN',
    },
    create: {
      name: 'Platform Owner',
      email: 'freetubeyoyo@gmail.com',
      passwordHash: adminPassword,
      role: 'ADMIN',
      sellerProfile: {
        create: {
          storeName: 'DigiMarket Originals',
          slug: 'digimarket-originals',
          bio: 'Official digital products by the platform owner.',
          isPlatformOwner: true,
          commissionRate: 0,
          isVerified: true,
        },
      },
    },
    include: { sellerProfile: true },
  });

  const codeCat = await prisma.category.findUnique({ where: { slug: 'code-templates' } });
  const uiCat = await prisma.category.findUnique({ where: { slug: 'ui-kits' } });

  if (adminUser.sellerProfile) {
    await prisma.product.upsert({
      where: { slug: 'saas-nextjs-starter-pro' },
      update: {},
      create: {
        sellerId: adminUser.sellerProfile.id,
        categoryId: codeCat?.id,
        title: 'SaaS Next.js + Prisma Starter Pro',
        slug: 'saas-nextjs-starter-pro',
        shortDescription:
          'Production-ready multi-tenant SaaS boilerplate with Auth, Razorpay billing, and Admin dashboard.',
        description:
          'Ship your SaaS in days instead of months. Includes TypeScript, Tailwind CSS, Prisma MySQL schema, Razorpay subscriptions, and role-based dashboards.',
        price: 1999,
        compareAtPrice: 3499,
        thumbnailUrl:
          'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=900&auto=format&fit=crop',
        fileKey: 'demo/saas-starter.zip',
        fileName: 'saas-nextjs-starter-pro.zip',
        fileSizeBytes: 4820000,
        version: '2.1.0',
        licenseType: 'COMMERCIAL',
        status: 'APPROVED',
        isFeatured: true,
        ratingAvg: 4.9,
        ratingCount: 42,
      },
    });

    await prisma.product.upsert({
      where: { slug: 'fintech-mobile-ui-kit' },
      update: {},
      create: {
        sellerId: adminUser.sellerProfile.id,
        categoryId: uiCat?.id,
        title: 'FinTech Mobile App UI Kit (120+ Screens)',
        slug: 'fintech-mobile-ui-kit',
        shortDescription:
          'Complete Figma design system with dark/light mode, auto-layout, and Flutter-ready components.',
        description:
          'Designed for modern banking, crypto, and digital wallet apps. Includes 120+ responsive screens, design tokens, and icon pack.',
        price: 899,
        compareAtPrice: 1499,
        thumbnailUrl:
          'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=900&auto=format&fit=crop',
        fileKey: 'demo/fintech-ui-kit.zip',
        fileName: 'fintech-mobile-ui-kit.zip',
        fileSizeBytes: 18400000,
        version: '1.4.0',
        licenseType: 'PERSONAL',
        status: 'APPROVED',
        isFeatured: true,
        ratingAvg: 4.8,
        ratingCount: 28,
      },
    });
  }

  // Dummy Seller Account for Seller Admin Panel (/seller)
  const sellerPassword = await bcrypt.hash('Seller@1234', 10);
  const sellerUser = await prisma.user.upsert({
    where: { email: 'seller@digimarket.local' },
    update: { passwordHash: sellerPassword, role: 'SELLER' },
    create: {
      name: 'Demo Creator',
      email: 'seller@digimarket.local',
      passwordHash: sellerPassword,
      role: 'SELLER',
      emailVerified: true,
      sellerProfile: {
        create: {
          storeName: 'PixelCraft Studio',
          slug: 'pixelcraft-studio',
          bio: 'Independent creator store for Notion systems, UI kits, and digital guides.',
          isVerified: true,
          availableBalance: 2500,
          totalEarned: 4500,
          upiId: 'pixelcraft@okicici',
        },
      },
    },
    include: { sellerProfile: true },
  });

  if (sellerUser.sellerProfile) {
    await prisma.product.upsert({
      where: { slug: 'creator-notion-os-bundle' },
      update: {},
      create: {
        sellerId: sellerUser.sellerProfile.id,
        categoryId: codeCat?.id,
        title: 'Creator Notion OS Bundle',
        slug: 'creator-notion-os-bundle',
        shortDescription:
          'All-in-one Notion workspace for freelancers, content creators, and indie hackers.',
        description:
          'Includes project tracker, invoice log, content calendar, and client CRM templates.',
        price: 599,
        compareAtPrice: 999,
        thumbnailUrl:
          'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=900&auto=format&fit=crop',
        fileKey: 'demo/notion-os.zip',
        fileName: 'creator-notion-os-bundle.zip',
        fileSizeBytes: 2450000,
        version: '1.0.0',
        licenseType: 'PERSONAL',
        status: 'APPROVED',
        ratingAvg: 4.7,
        ratingCount: 19,
      },
    });
  }

  // Dummy Buyer Account for User Panel (/dashboard)
  const buyerPassword = await bcrypt.hash('Buyer@1234', 10);
  await prisma.user.upsert({
    where: { email: 'buyer@digimarket.local' },
    update: { passwordHash: buyerPassword, role: 'USER' },
    create: {
      name: 'Demo Buyer',
      email: 'buyer@digimarket.local',
      passwordHash: buyerPassword,
      role: 'USER',
      emailVerified: true,
      loyaltyPoints: 120,
    },
  });

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
