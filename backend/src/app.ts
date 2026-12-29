import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth.routes';
import productRoutes from './routes/products.routes';
import orderRoutes from './routes/orders.routes';
import sellerRoutes from './routes/seller.routes';
import adminRoutes from './routes/admin.routes';
import aiRoutes from './routes/ai.routes';
import cartRoutes from './routes/cart.routes';
import couponRoutes from './routes/coupons.routes';
import returnRoutes from './routes/returns.routes';
import notificationRoutes from './routes/notifications.routes';
import ticketRoutes from './routes/tickets.routes';
import integrationRoutes from './routes/integrations.routes';

const app = express();

app.use(helmet());
app.use(compression({ threshold: 1024 }));
app.use(
  cors({
    origin: env.frontendUrl === '*' ? true : [env.frontendUrl, 'http://localhost:3000'],
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.set('etag', 'strong');

// Fast LiteSpeed + browser stale-while-revalidate headers on public catalog endpoints
app.use('/api/v1/products', (req, res, next) => {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.setHeader('X-LiteSpeed-Cache-Control', 'public,max-age=60');
  } else {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-LiteSpeed-Cache-Control', 'no-cache');
  }
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/seller', sellerRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use('/api/v1/cart', cartRoutes);
app.use('/api/v1/coupons', couponRoutes);
app.use('/api/v1/returns', returnRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/tickets', ticketRoutes);
app.use('/api/v1/integrations', integrationRoutes);

app.use(errorHandler);

export default app;
