import { createHash } from 'node:crypto';
import { supabaseAdmin } from './supabase.js';

export type AuditAction = 'scan_created' | 'photo_added';

const GENESIS_HASH = 'GENESIS';
const PAGE_SIZE = 200;

type ScanData = {
  id: string;
  room_id: string;
  user_id: string;
  scanned_at: string;
  checklist: unknown;
  photo_url: string | null;
};

type AuditRow = {
  id: number;
  scan_id: string;
  actor_id: string;
  action: AuditAction;
  created_at: string;
  prev_hash: string;
  hash: string;
};

// jsonb does not keep key order, so keys are sorted before hashing
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;

  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`);
    return `{${entries.join(',')}}`;
  }

  return JSON.stringify(value);
}

function computeHash(row: Omit<AuditRow, 'id' | 'hash'>, scan: ScanData) {
  // The hash covers the scan itself, so editing a scan also breaks the chain
  const data =
    row.action === 'scan_created'
      ? {
          roomId: scan.room_id,
          userId: scan.user_id,
          scannedAt: new Date(scan.scanned_at).toISOString(),
          checklist: scan.checklist,
        }
      : { photoUrl: scan.photo_url };

  const payload = stableStringify({
    prevHash: row.prev_hash,
    scanId: row.scan_id,
    actorId: row.actor_id,
    action: row.action,
    createdAt: new Date(row.created_at).toISOString(),
    data,
  });

  return createHash('sha256').update(payload).digest('hex');
}

// Writes run one at a time so two entries never share the same previous hash.
// This is enough for a single server instance.
let queue: Promise<unknown> = Promise.resolve();

export function appendAudit(scan: ScanData, actorId: string, action: AuditAction) {
  const task = queue.then(() => insertEntry(scan, actorId, action));
  queue = task.catch(() => undefined);
  return task;
}

async function insertEntry(scan: ScanData, actorId: string, action: AuditAction) {
  // Skip if already logged, so a retried request does not add a second entry
  const { data: existing, error: existingError } = await supabaseAdmin
    .from('audit_log')
    .select('id')
    .eq('scan_id', scan.id)
    .eq('action', action)
    .limit(1);

  if (existingError) throw existingError;
  if (existing.length > 0) return;

  const { data: last, error: lastError } = await supabaseAdmin
    .from('audit_log')
    .select('hash')
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastError) throw lastError;

  const row = {
    scan_id: scan.id,
    actor_id: actorId,
    action,
    created_at: new Date().toISOString(),
    prev_hash: last?.hash ?? GENESIS_HASH,
  };

  const { error } = await supabaseAdmin
    .from('audit_log')
    .insert({ ...row, hash: computeHash(row, scan) });

  if (error) throw error;
}

// Walks the whole log and recomputes every hash
export async function verifyChain() {
  let prevHash = GENESIS_HASH;
  let lastId = 0;
  let checked = 0;

  while (true) {
    const { data: rows, error } = await supabaseAdmin
      .from('audit_log')
      .select('*')
      .gt('id', lastId)
      .order('id')
      .limit(PAGE_SIZE);

    if (error) throw error;
    if (rows.length === 0) return { valid: true, checked, brokenAt: null };

    const { data: scans, error: scansError } = await supabaseAdmin
      .from('scans')
      .select('id, room_id, user_id, scanned_at, checklist, photo_url')
      .in('id', rows.map((r) => r.scan_id));

    if (scansError) throw scansError;

    const scansById = new Map((scans as ScanData[]).map((s) => [s.id, s]));

    for (const row of rows as AuditRow[]) {
      const scan = scansById.get(row.scan_id);

      if (!scan || row.prev_hash !== prevHash || row.hash !== computeHash(row, scan)) {
        return { valid: false, checked, brokenAt: row.id };
      }

      prevHash = row.hash;
      lastId = row.id;
      checked++;
    }
  }
}