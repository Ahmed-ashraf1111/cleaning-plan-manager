import type { FastifyInstance } from 'fastify';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase.js';
import { verifyChain } from '../lib/audit.js';
import { getRoomStatus, toLocal, type Frequency } from '../lib/schedule.js';
import { requireAdmin, requireAuth } from '../plugins/auth.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 7;
const MAX_ROWS = 1000;

const proofQuery = z.object({
  format: z.enum(['pdf', 'csv']),
  roomId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

type ScheduleRow = {
  id: string;
  frequency: Frequency;
  window_start: string;
  window_end: string;
  created_at: string;
  rooms: { id: string; name: string; floor: number };
  profiles: { name: string };
};

type ProofRow = {
  id: string;
  scanned_at: string;
  synced_at: string;
  checklist: { label: string; checked: boolean }[];
  photo_url: string | null;
  rooms: { name: string; floor: number };
  profiles: { name: string };
};

function formatTime(value: string) {
  const local = toLocal(new Date(value));
  return `${local.date} ${local.time}`;
}

function checklistSummary(row: ProofRow) {
  const done = row.checklist.filter((item) => item.checked).length;
  return `${done} of ${row.checklist.length}`;
}

// Quotes every cell and stops spreadsheet apps from running it as a formula
function csvCell(value: string) {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildCsv(rows: ProofRow[]) {
  const header = ['Scan ID', 'Room', 'Floor', 'Staff', 'Scanned at', 'Synced at', 'Checklist', 'Photo'];

  const lines = rows.map((row) =>
    [
      row.id,
      row.rooms.name,
      String(row.rooms.floor),
      row.profiles.name,
      formatTime(row.scanned_at),
      formatTime(row.synced_at),
      checklistSummary(row),
      row.photo_url ? 'Yes' : 'No',
    ]
      .map(csvCell)
      .join(','),
  );

  // The BOM makes Excel read the file as UTF-8
  return `\uFEFF${[header.map(csvCell).join(','), ...lines].join('\r\n')}`;
}

function buildPdf(rows: ProofRow[]) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text('Cleaning Proof Report');
    doc
      .fontSize(10)
      .fillColor('gray')
      .text(`Generated ${formatTime(new Date().toISOString())} - ${rows.length} cleanings`);
    doc.moveDown();

    for (const row of rows) {
      // Keep one entry on the same page
      if (doc.y > 740) doc.addPage();

      doc.fillColor('black').fontSize(12).text(`${row.rooms.name} (floor ${row.rooms.floor})`);
      doc
        .fontSize(10)
        .text(`Staff: ${row.profiles.name}`)
        .text(`Scanned: ${formatTime(row.scanned_at)}   Synced: ${formatTime(row.synced_at)}`)
        .text(`Checklist: ${checklistSummary(row)}   Photo: ${row.photo_url ? 'Yes' : 'No'}`)
        .fillColor('gray')
        .text(`Scan ID: ${row.id}`);
      doc.moveDown();
    }

    doc.end();
  });
}

export async function reportRoutes(app: FastifyInstance) {
  const adminOnly = { preHandler: [requireAuth, requireAdmin] };

  // Rooms that are late now, plus daily cleanings missed in the last week
  app.get('/reports/overdue', adminOnly, async () => {
    const { data, error } = await supabaseAdmin
      .from('cleaning_schedules')
      .select(
        'id, frequency, window_start, window_end, created_at, rooms!inner(id, name, floor, is_active), profiles(name)',
      )
      .eq('is_active', true)
      .eq('rooms.is_active', true);

    if (error) throw error;

    const schedules = data as unknown as ScheduleRow[];
    const since = new Date(Date.now() - (HISTORY_DAYS + 2) * DAY_MS).toISOString();

    const { data: scans, error: scansError } = await supabaseAdmin
      .from('scans')
      .select('room_id, scanned_at')
      .gte('scanned_at', since);

    if (scansError) throw scansError;

    const overdue = [];
    const missed = [];

    for (const s of schedules) {
      const scanTimes = scans
        .filter((scan) => scan.room_id === s.rooms.id)
        .map((scan) => scan.scanned_at as string);

      const entry = {
        scheduleId: s.id,
        roomId: s.rooms.id,
        room: s.rooms.name,
        floor: s.rooms.floor,
        staff: s.profiles.name,
        windowStart: s.window_start.slice(0, 5),
        windowEnd: s.window_end.slice(0, 5),
      };

      if (getRoomStatus(s.frequency, s.window_end, scanTimes) === 'overdue') {
        overdue.push(entry);
      }

      if (s.frequency !== 'daily') continue;

      const cleanedDays = new Set(scanTimes.map((t) => toLocal(new Date(t)).date));
      const startDay = toLocal(new Date(s.created_at)).date;

      for (let i = 1; i <= HISTORY_DAYS; i++) {
        const date = toLocal(new Date(Date.now() - i * DAY_MS)).date;
        if (date >= startDay && !cleanedDays.has(date)) missed.push({ ...entry, date });
      }
    }

    return { overdue, missed };
  });

  app.get('/reports/proof', adminOnly, async (request, reply) => {
    const filters = proofQuery.parse(request.query);

    let query = supabaseAdmin
      .from('scans')
      .select('id, scanned_at, synced_at, checklist, photo_url, rooms(name, floor), profiles(name)');

    if (filters.roomId) query = query.eq('room_id', filters.roomId);
    if (filters.userId) query = query.eq('user_id', filters.userId);
    if (filters.from) query = query.gte('scanned_at', filters.from);
    if (filters.to) query = query.lte('scanned_at', filters.to);

    const { data, error } = await query.order('scanned_at', { ascending: false }).limit(MAX_ROWS);

    if (error) throw error;

    const rows = data as unknown as ProofRow[];
    const fileName = `cleaning-proof-${toLocal(new Date()).date}.${filters.format}`;
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);

    if (filters.format === 'csv') {
      return reply.type('text/csv; charset=utf-8').send(buildCsv(rows));
    }

    return reply.type('application/pdf').send(await buildPdf(rows));
  });

  app.get('/audit/verify', adminOnly, async () => verifyChain());
}