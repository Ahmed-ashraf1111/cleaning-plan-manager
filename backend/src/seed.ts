import { createHash } from 'node:crypto';
import { supabaseAdmin } from './lib/supabase.js';
import { appendAudit } from './lib/audit.js';
import { toLocal } from './lib/schedule.js';

// Demo data. Safe to run more than once
const DAY_MS = 24 * 60 * 60 * 1000;
const MISSED = { room: 'Room 203', daysAgo: 3 };

const ROOMS = [1, 2].flatMap((floor) =>
  [1, 2, 3, 4, 5].map((n) => ({ name: `Room ${floor}0${n}`, floor })),
);

async function ensureUser(email: string, password: string, name: string, role: 'staff' | 'admin') {
  const { data, error } = await supabaseAdmin.auth.admin.listUsers();
  if (error) throw error;

  let id = data.users.find((u) => u.email === email)?.id;

  if (!id) {
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });
    if (created.error) throw created.error;
    id = created.data.user.id;
  }

  const { error: roleError } = await supabaseAdmin.from('profiles').update({ role }).eq('id', id);
  if (roleError) throw roleError;

  return id;
}

async function ensureRoom(room: { name: string; floor: number }) {
  const { data, error } = await supabaseAdmin
    .from('rooms')
    .select('id')
    .eq('name', room.name)
    .limit(1);
  if (error) throw error;
  if (data.length > 0) return data[0].id as string;

  const inserted = await supabaseAdmin.from('rooms').insert(room).select('id').single();
  if (inserted.error) throw inserted.error;
  return inserted.data.id as string;
}

// Backdated so the past week counts in the missed report
async function ensureSchedule(roomId: string, staffId: string) {
  const createdAt = new Date(Date.now() - 8 * DAY_MS).toISOString();

  const { data, error } = await supabaseAdmin
    .from('cleaning_schedules')
    .select('id')
    .eq('room_id', roomId)
    .limit(1);
  if (error) throw error;

  const result =
    data.length > 0
      ? await supabaseAdmin
          .from('cleaning_schedules')
          .update({ created_at: createdAt })
          .eq('id', data[0].id)
      : await supabaseAdmin.from('cleaning_schedules').insert({
          room_id: roomId,
          assigned_to: staffId,
          frequency: 'daily',
          window_start: '08:00',
          window_end: '23:00',
          created_at: createdAt,
        });

  if (result.error) throw result.error;
}

// Same room and day always give the same id, so reruns do not duplicate scans
function scanId(roomId: string, date: string) {
  const h = createHash('sha256').update(`${roomId}:${date}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function addScan(roomId: string, staffId: string, date: string, minute: number) {
  const id = scanId(roomId, date);
  const scannedAt = `${date}T08:${String(minute).padStart(2, '0')}:00.000Z`;

  const existing = await supabaseAdmin.from('scans').select('*').eq('id', id).maybeSingle();
  if (existing.error) throw existing.error;

  let scan = existing.data;

  if (!scan) {
    const inserted = await supabaseAdmin
      .from('scans')
      .insert({
        id,
        room_id: roomId,
        user_id: staffId,
        scanned_at: scannedAt,
        synced_at: scannedAt,
        checklist: [
          { label: 'Floor mopped', checked: true },
          { label: 'Bins emptied', checked: true },
        ],
      })
      .select()
      .single();
    if (inserted.error) throw inserted.error;
    scan = inserted.data;
  }

  await appendAudit(scan, staffId, 'scan_created');
}

await ensureUser('admin@example.com', 'Admin@12345', 'Admin User', 'admin');
const staffId = await ensureUser('staff@example.com', 'Staff@12345', 'Staff User', 'staff');

const rooms = [];
for (const room of ROOMS) {
  const id = await ensureRoom(room);
  await ensureSchedule(id, staffId);
  rooms.push({ ...room, id });
}

// Oldest day first so the audit log stays in time order
for (let daysAgo = 7; daysAgo >= 1; daysAgo--) {
  const date = toLocal(new Date(Date.now() - daysAgo * DAY_MS)).date;

  for (const [index, room] of rooms.entries()) {
    if (room.name === MISSED.room && daysAgo === MISSED.daysAgo) continue;
    await addScan(room.id, staffId, date, index * 5);
  }
}

console.log('Seed finished');