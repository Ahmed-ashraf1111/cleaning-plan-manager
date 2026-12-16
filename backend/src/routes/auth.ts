import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { supabaseAdmin, supabaseAnon } from '../lib/supabase.js';
import { HttpError } from '../lib/errors.js';
import { requireAuth } from '../plugins/auth.js';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const forgotSchema = z.object({
  email: z.string().trim().email(),
});

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', async (request, reply) => {
    const body = registerSchema.parse(request.body);

    // Admin API so the email is confirmed right away (easier for the demo)
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: { name: body.name },
    });

    if (error || !data.user) {
      throw new HttpError(400, 'Bad Request', error?.message ?? 'Could not register');
    }

    return reply.code(201).send({
      id: data.user.id,
      email: data.user.email,
      name: body.name,
      role: 'staff',
    });
  });

  app.post('/auth/login', async (request) => {
    const body = loginSchema.parse(request.body);

    const { data, error } = await supabaseAnon.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error || !data.session) {
      throw new HttpError(401, 'Unauthorized', 'Invalid email or password');
    }

    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
    };
  });

  app.post('/auth/forgot-password', async (request) => {
    const body = forgotSchema.parse(request.body);

    await supabaseAnon.auth.resetPasswordForEmail(body.email);

    // Same answer whether the email exists or not, so nobody can probe accounts
    return { message: 'If this email is registered, a reset link has been sent' };
  });

  app.get('/auth/me', { preHandler: requireAuth }, async (request) => {
    return request.user;
  });
}