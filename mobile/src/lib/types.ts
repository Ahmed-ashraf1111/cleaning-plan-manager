export type RoomStatus = "due" | "done" | "overdue";

export type ScanRecord = {
  id: string;
  scanned_at: string;
  synced_at: string | null;
  checklist: { label: string; checked: boolean }[];
  photo_url: string | null;
  rooms: { name: string; floor: number } | null;
};

export type ScanPage = {
  items: ScanRecord[];
  page: number;
  limit: number;
  total: number;
};

export type Room = {
  id: string;
  scheduleId: string;
  name: string;
  floor: number;
  frequency: string;
  windowStart: string;
  windowEnd: string;
  status: RoomStatus;
};