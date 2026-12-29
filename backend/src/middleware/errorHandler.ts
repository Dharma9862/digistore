import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  const msg = err instanceof Error ? err.message : '';
  if (msg.includes("Can't reach database server") || msg.includes('PrismaClientInitializationError')) {
    res.status(503).json({
      error: 'Database is not connected. Start MySQL or configure DATABASE_URL in backend/.env.',
    });
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
