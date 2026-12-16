import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase.js';
import { HttpError } from '../lib/errors.js';
import { appendAudit } from '../lib/audit.js';
import { requireAdmin, requireAuth } from '../plugins/auth.js';

const PHOTO_BUCKET = 'scan-photos';
const SIGNED_URL_SECONDS = 60 * 60;
const PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const idParams = z.object({ id: z.string().uuid() });

const scanBody = z.object({
  scanId: z.string().uuid(),
  qrToken: z.string().min(1).max(100),
  scannedAt: z
    .string()
    .datetime({ offset: true })
    // Small margin for phones with a slightly wrong clock
    .refine((v) => Date.parse(v) <= Date.now() + 5 * 60 * 1000, 'Time is in the future'),
  checklist: z
    .array(z.object({ label: z.string().min(1).max(100), checked: z.boolean() }))
    .max(30)
    .default([]),
});

const syncBody = z.object({ scans: z.array(scanBody).min(1).max(50) });

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const adminQuery = pageQuery.extend({
  roomId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

type ScanRow = {
  id: string;
  room_id: string;
  user_id: string;
  scanned_at: string;
  synced_at: string;
  checklist: unknown;
  photo_url: string | null;
};

async function findScan(id: string) {
  const { data, error } = await supabaseAdmin.from('scans').select('*').eq('id', id).maybeSingle();

  if (error) throw error;
  return data as ScanRow | null;
}

// Sending the same scan id again returns the stored scan instead of a copy
async function saveScan(input: z.infer<typeof scanBody>, userId: string) {
  let scan = await findScan(input.scanId);
  let created = false;

  if (!scan) {
    const { data: room, error: roomError } = await supabaseAdmin
      .from('rooms')
      .select('id')
      .eq('qr_token', input.qrToken)
      .eq('is_active', true)
      .maybeSingle();

    if (roomError) throw roomError;
    if (!room) throw new HttpError(404, 'Not Found', 'Invalid room QR code');

    const { data, error } = await supabaseAdmin
      .from('scans')
      .insert({
        id: input.scanId,
        room_id: room.id,
        user_id: userId,
        scanned_at: input.scannedAt,
        checklist: input.checklist,
      })
      .select()
      .single();

    // 23505 means another request inserted the same id a moment ago
    if (error && error.code !== '23505') throw error;

    created = !error;
    scan = error ? await findScan(input.scanId) : (data as ScanRow);
  }

  if (!scan || scan.user_id !== userId) {
    throw new HttpError(409, 'Conflict', 'Scan id is already used');
  }

  // Also repairs a missing log entry if an earlier request stopped halfway
  await appendAudit(scan, userId, 'scan_created');

  return { scan, created };
}

// The bucket is private, so photos are only reachable through signed links
async function withPhotoLinks<T extends { photo_url: string | null }>(scans: T[]) {
  const paths = scans.flatMap((s) => (s.photo_url ? [s.photo_url] : []));
  if (paths.length === 0) return scans;

  const { data, error } = await supabaseAdmin.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_SECONDS);

  if (error) throw error;

  const links = new Map(data.map((item) => [item.path, item.signedUrl]));
  return scans.map((s) => ({ ...s, photo_url: s.photo_url ? links.get(s.photo_url) ?? null : null }));
}

export async function scanRoutes(app: FastifyInstance) {
  const loggedIn = { preHandler: requireAuth };

  app.post('/scans', loggedIn, async (request, reply) => {
    const body = scanBody.parse(request.body);
    const { scan, created } = await saveScan(body, request.user!.id);

    return reply.code(created ? 201 : 200).send(scan);
  });

  // Offline buffer upload. One bad scan does not fail the whole batch
  app.post('/scans/sync', loggedIn, async (request) => {
    const { scans } = syncBody.parse(request.body);
    const results = [];

    for (const item of scans) {
      try {
        const { created } = await saveScan(item, request.user!.id);
        results.push({ scanId: item.scanId, status: created ? 'created' : 'duplicate' });
      } catch (err) {
        // Unexpected errors are thrown so the app retries the batch later
        if (!(err instanceof HttpError)) throw err;
        results.push({ scanId: item.scanId, status: 'rejected', message: err.message });
      }
    }

    return { results };
  });

  app.post('/scans/:id/photo', loggedIn, async (request) => {
    const { id } = idParams.parse(request.params);
    const userId = request.user!.id;
    const scan = await findScan(id);

    if (!scan || scan.user_id !== userId) {
      throw new HttpError(404, 'Not Found', 'Scan not found');
    }

    // A proof photo cannot be replaced once saved
    if (scan.photo_url) {
      await appendAudit(scan, userId, 'photo_added');
      return (await withPhotoLinks([scan]))[0];
    }

    const file = await request.file();
    if (!file) throw new HttpError(400, 'Bad Request', 'Photo file is required');

    const extension = PHOTO_TYPES[file.mimetype];
    if (!extension) throw new HttpError(400, 'Bad Request', 'Only JPG, PNG or WEBP photos');

    const path = `${userId}/${id}.${extension}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from(PHOTO_BUCKET)
      .upload(path, await file.toBuffer(), { contentType: file.mimetype, upsert: true });

    if (uploadError) throw uploadError;

    const { data, error } = await supabaseAdmin
      .from('scans')
      .update({ photo_url: path })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await appendAudit(data as ScanRow, userId, 'photo_added');
    return (await withPhotoLinks([data as ScanRow]))[0];
  });

  app.get('/scans/my', loggedIn, async (request) => {
    const { page, limit } = pageQuery.parse(request.query);
    const from = (page - 1) * limit;

    const { data, count, error } = await supabaseAdmin
      .from('scans')
      .select('*, rooms(name, floor)', { count: 'exact' })
      .eq('user_id', request.user!.id)
      .order('scanned_at', { ascending: false })
      .range(from, from + limit - 1);

    if (error) throw error;
    return { items: await withPhotoLinks(data), page, limit, total: count ?? 0 };
  });

  app.get('/scans', { preHandler: [requireAuth, requireAdmin] }, async (request) => {
    const filters = adminQuery.parse(request.query);
    const from = (filters.page - 1) * filters.limit;

    let query = supabaseAdmin
      .from('scans')
      .select('*, rooms(name, floor), profiles(name)', { count: 'exact' });

    if (filters.roomId) query = query.eq('room_id', filters.roomId);
    if (filters.userId) query = query.eq('user_id', filters.userId);
    if (filters.from) query = query.gte('scanned_at', filters.from);
    if (filters.to) query = query.lte('scanned_at', filters.to);

    const { data, count, error } = await query
      .order('scanned_at', { ascending: false })
      .range(from, from + filters.limit - 1);

    if (error) throw error;

    return {
      items: await withPhotoLinks(data),
      page: filters.page,
      limit: filters.limit,
      total: count ?? 0,
    };
  });
}