import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import { ZodError } from 'zod';
import { config } from './lib/config.js';
import { HttpError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { roomRoutes } from './routes/rooms.js';
import { scanRoutes } from './routes/scans.js';
import { reportRoutes } from './routes/reports.js';
import { dashboardRoutes } from './routes/dashboard.js';

const app = Fastify({ logger: true });

await app.register(helmet);
await app.register(cors, {
  origin: true,
  methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
});
await app.register(rateLimit, { max: 100, timeWindow: '1 minute' });
await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

// One error format for the whole API: { statusCode, error, message }
app.setErrorHandler((err, _request, reply) => {
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message });
  }

  if (err instanceof HttpError) {
    return reply
      .code(err.statusCode)
      .send({ statusCode: err.statusCode, error: err.error, message: err.message });
  }

  const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
  const message = statusCode >= 500 ? 'Internal server error' : (err as Error).message;
  if (statusCode >= 500) app.log.error(err);

  return reply.code(statusCode).send({
    statusCode,
    error: statusCode >= 500 ? 'Internal Server Error' : 'Error',
    message,
  });
});

app.get('/health', async () => {
  return { status: 'ok' };
});

await app.register(authRoutes);
await app.register(roomRoutes);
await app.register(scanRoutes);
await app.register(reportRoutes);
await app.register(dashboardRoutes);

app.listen({ port: config.PORT, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});