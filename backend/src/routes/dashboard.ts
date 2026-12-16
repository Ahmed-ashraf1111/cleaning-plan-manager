import type { FastifyInstance } from 'fastify';
import { supabaseAdmin } from '../lib/supabase.js';
import { getRoomStatus, toLocal, type Frequency } from '../lib/schedule.js';
import { requireAdmin, requireAuth } from '../plugins/auth.js';

const DAY_MS = 24 * 60 * 60 * 1000;

type ScheduleRow = {
  frequency: Frequency;
  window_end: string;
  assigned_to: string;
  rooms: { id: string };
};

export async function dashboardRoutes(app: FastifyInstance) {
  const adminOnly = { preHandler: [requireAuth, requireAdmin] };

  // Staff list for the assignment dropdown
  app.get('/staff', adminOnly, async () => {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, name, role')
      .order('name', { ascending: true });

    if (error) throw error;
    return data;
  });

  // Numbers for the dashboard cards
  app.get('/reports/kpis', adminOnly, async () => {
    const { data, error } = await supabaseAdmin
      .from('cleaning_schedules')
      .select('frequency, window_end, assigned_to, rooms!inner(id, is_active)')
      .eq('is_active', true)
      .eq('rooms.is_active', true);

    if (error) throw error;

    const schedules = data as unknown as ScheduleRow[];
    const since = new Date(Date.now() - 9 * DAY_MS).toISOString();

    const { data: scans, error: scansError } = await supabaseAdmin
      .from('scans')
      .select('room_id, scanned_at')
      .gte('scanned_at', since);

    if (scansError) throw scansError;

    const today = toLocal(new Date()).date;
    const cleaningsToday = scans.filter(
      (scan) => toLocal(new Date(scan.scanned_at as string)).date === today,
    ).length;

    let overdue = 0;
    for (const s of schedules) {
      const times = scans
        .filter((scan) => scan.room_id === s.rooms.id)
        .map((scan) => scan.scanned_at as string);
      if (getRoomStatus(s.frequency, s.window_end, times) === 'overdue') overdue++;
    }

    return {
      cleaningsToday,
      overdue,
      staffOnDuty: new Set(schedules.map((s) => s.assigned_to)).size,
      totalRooms: schedules.length,
    };
  });
}