// Schedule times are stored without a timezone, so we read them as local time
const TIME_ZONE = 'Africa/Cairo';

export type Frequency = 'daily' | 'weekly';
export type RoomStatus = 'due' | 'done' | 'overdue';

// Returns the local date (YYYY-MM-DD) and time (HH:MM:SS) of a moment
export function toLocal(moment: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(moment);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}:${get('second')}`,
  };
}

// The work week starts on Saturday
function weekStart(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  const daysSinceSaturday = (day.getUTCDay() + 1) % 7;
  day.setUTCDate(day.getUTCDate() - daysSinceSaturday);
  return day.toISOString().slice(0, 10);
}

export function getRoomStatus(
  frequency: Frequency,
  windowEnd: string,
  scanTimes: string[],
  now: Date = new Date(),
): RoomStatus {
  const today = toLocal(now);
  const periodStart = frequency === 'daily' ? today.date : weekStart(today.date);

  const cleaned = scanTimes.some((t) => toLocal(new Date(t)).date >= periodStart);
  if (cleaned) return 'done';

  // A weekly room can only be overdue on the last day of the week (Friday)
  const lastDay = frequency === 'daily' || new Date(`${today.date}T00:00:00Z`).getUTCDay() === 5;

  return lastDay && today.time > windowEnd ? 'overdue' : 'due';
}