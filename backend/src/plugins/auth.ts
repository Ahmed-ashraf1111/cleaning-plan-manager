import type { FastifyReply, FastifyRequest } from 'fastify';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError } from '../lib/errors.js';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: 'staff' | 'admin';
};

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}

// Reads the Bearer token, verifies it with Supabase and loads the profile
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply) {
  const header = request.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    throw new HttpError(401, 'Unauthorized', 'Missing bearer token');
  }

  const token = header.slice(7);
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) {
    throw new HttpError(401, 'Unauthorized', 'Invalid or expired token');
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('name, role')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    throw new HttpError(401, 'Unauthorized', 'Profile not found');
  }

  request.user = {
    id: data.user.id,
    email: data.user.email ?? '',
    name: profile.name,
    role: profile.role,
  };
}

// Use after requireAuth on admin-only routes
export async function requireAdmin(request: FastifyRequest, _reply: FastifyReply) {
  if (request.user?.role !== 'admin') {
    throw new HttpError(403, 'Forbidden', 'Admin access required');
  }
}