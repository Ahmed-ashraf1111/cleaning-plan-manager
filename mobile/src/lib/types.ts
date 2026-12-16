export type RoomStatus = "due" | "done" | "overdue";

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