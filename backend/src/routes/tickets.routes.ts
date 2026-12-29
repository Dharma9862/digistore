import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
router.use(authenticate);

// List tickets (Admin sees all; Buyer/Seller sees own)
router.get('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const tickets = await prisma.supportTicket.findMany({
      where: req.user!.role === 'ADMIN' ? {} : { userId: req.user!.userId },
      include: {
        user: { select: { name: true, email: true } },
        messages: {
          include: { sender: { select: { name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
});

// Create a support ticket with initial message
router.post('/', async (req: AuthRequest, res: Response, next) => {
  try {
    const { subject, message } = z
      .object({
        subject: z.string().min(3).max(150),
        message: z.string().min(5).max(2000),
      })
      .parse(req.body);

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: req.user!.userId,
        subject,
        messages: {
          create: {
            senderId: req.user!.userId,
            message,
          },
        },
      },
      include: { messages: true },
    });
    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
});

// Reply to a ticket
router.post('/:id/messages', async (req: AuthRequest, res: Response, next) => {
  try {
    const { message } = z.object({ message: z.string().min(1).max(2000) }).parse(req.body);
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!ticket) throw new AppError('Ticket not found', 404);
    if (req.user!.role !== 'ADMIN' && ticket.userId !== req.user!.userId) {
      throw new AppError('Access denied', 403);
    }

    const msg = await prisma.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: req.user!.userId,
        message,
      },
    });
    await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: { updatedAt: new Date() },
    });
    res.status(201).json({ message: msg });
  } catch (err) {
    next(err);
  }
});

export default router;
