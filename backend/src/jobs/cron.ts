import { prisma } from '../config/prisma';

export function startScheduledJobs() {
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  setInterval(async () => {
    try {
      const cutoff = new Date(Date.now() - ONE_DAY_MS);
      const staleCarts = await prisma.cartItem.findMany({
        where: { createdAt: { lt: cutoff } },
        select: { userId: true },
        distinct: ['userId'],
      });

      for (const item of staleCarts) {
        await prisma.notification.create({
          data: {
            userId: item.userId,
            title: 'Items waiting in your DigiMarket cart',
            body: 'Complete your checkout to unlock your digital & physical products.',
          },
        });
      }
    } catch {
      // Skip cycle if DB is not connected yet
    }
  }, ONE_DAY_MS);
}
