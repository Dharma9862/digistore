import http from 'http';
import { Server } from 'socket.io';
import app from './app';
import { env } from './config/env';
import { startScheduledJobs } from './jobs/cron';

const server = http.createServer(app);

export const io = new Server(server, {
  cors: {
    origin: env.frontendUrl === '*' ? true : [env.frontendUrl, 'http://localhost:3000'],
    credentials: true,
  },
});

io.on('connection', (socket) => {
  socket.on('join_user', (userId: string) => {
    if (userId) socket.join(`user:${userId}`);
  });

  socket.on('send_chat', (payload: { receiverId: string; message: string; senderName: string }) => {
    if (payload.receiverId) {
      io.to(`user:${payload.receiverId}`).emit('new_chat', payload);
    }
  });
});

export function emitSyncEvent(topic: string, payload?: unknown) {
  io.emit('dm_sync', { topic, payload, ts: Date.now() });
}

server.listen(env.port, () => {
  startScheduledJobs();
  console.log(`DigiMarket API + WebSocket listening on port ${env.port} (${env.nodeEnv})`);
});
