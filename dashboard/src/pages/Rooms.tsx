import { useCallback, useEffect, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  Loader2,
  Pencil,
  Plus,
  Printer,
  QrCode,
  X,
} from "lucide-react";
import { api } from "../lib/api";

type Schedule = {
  id: string;
  frequency: "daily" | "weekly";
  window_start: string;
  window_end: string;
  assigned_to: string;
  is_active: boolean;
};

type Room = {
  id: string;
  name: string;
  floor: number;
  qr_token: string;
  is_active: boolean;
  cleaning_schedules: Schedule[];
};

type Staff = { id: string; name: string; role: string };

type FormState = {
  name: string;
  floor: string;
  assignedTo: string;
  frequency: "daily" | "weekly";
  windowStart: string;
  windowEnd: string;
};

type ToastState = { msg: string; type: "success" | "error" } | null;

const emptyForm: FormState = {
  name: "",
  floor: "1",
  assignedTo: "",
  frequency: "daily",
  windowStart: "08:00",
  windowEnd: "23:00",
};

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-200 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950";

function activeSchedule(room: Room) {
  return room.cleaning_schedules.find((s) => s.is_active);
}

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastState>(null);
  const [editing, setEditing] = useState<Room | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [qrRoom, setQrRoom] = useState<Room | null>(null);
  const [confirmRoom, setConfirmRoom] = useState<Room | null>(null);

  const notify = (msg: string, type: "success" | "error" = "success") => setToast({ msg, type });

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api<Room[]>("/rooms"), api<Staff[]>("/staff")]);
      setRooms(r);
      setStaff(s);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (confirmRoom) setConfirmRoom(null);
      else if (qrRoom) setQrRoom(null);
      else if (editing) setEditing(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmRoom, qrRoom, editing]);

  function openNew() {
    setForm({ ...emptyForm, assignedTo: staff.find((s) => s.role === "staff")?.id ?? "" });
    setEditing("new");
  }

  function openEdit(room: Room) {
    const s = activeSchedule(room);
    setForm({
      name: room.name,
      floor: String(room.floor),
      assignedTo: s?.assigned_to ?? "",
      frequency: s?.frequency ?? "daily",
      windowStart: s ? s.window_start.slice(0, 5) : "08:00",
      windowEnd: s ? s.window_end.slice(0, 5) : "23:00",
    });
    setEditing(room);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const schedule = {
        assignedTo: form.assignedTo,
        frequency: form.frequency,
        windowStart: form.windowStart,
        windowEnd: form.windowEnd,
      };

      if (editing === "new") {
        const created = await api<{ id: string }>("/rooms", {
          method: "POST",
          body: JSON.stringify({ name: form.name.trim(), floor: Number(form.floor) }),
        });
        if (form.assignedTo) {
          await api(`/rooms/${created.id}/schedules`, {
            method: "POST",
            body: JSON.stringify(schedule),
          });
        }
        notify("Room created");
      } else {
        await api(`/rooms/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name: form.name.trim(), floor: Number(form.floor) }),
        });
        const s = activeSchedule(editing);
        if (form.assignedTo) {
          if (s) {
            await api(`/schedules/${s.id}`, { method: "PATCH", body: JSON.stringify(schedule) });
          } else {
            await api(`/rooms/${editing.id}/schedules`, {
              method: "POST",
              body: JSON.stringify(schedule),
            });
          }
        }
        notify("Room updated");
      }

      setEditing(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    }
    setBusy(false);
  }

  async function toggleActive(room: Room) {
    try {
      await api(`/rooms/${room.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !room.is_active }),
      });
      notify(room.is_active ? "Room disabled" : "Room enabled");
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  async function regenerate(room: Room) {
    setBusy(true);
    try {
      await api(`/rooms/${room.id}`, {
        method: "PATCH",
        body: JSON.stringify({ regenerateQr: true }),
      });
      notify("New QR generated");
      setConfirmRoom(null);
      setQrRoom(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
    setBusy(false);
  }

  const staffName = (id?: string) => staff.find((s) => s.id === id)?.name ?? "-";

  return (
    <div className="space-y-6">
      <div className="rise-in flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Rooms & Schedules</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage rooms, QR codes and cleaning schedules.
          </p>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-teal-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-teal-600 hover:to-emerald-600 hover:shadow-lg hover:shadow-teal-500/40 active:translate-y-0"
        >
          <Plus size={16} /> Add room
        </button>
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-950 dark:text-red-400">
          {error}
        </p>
      ) : null}

      <div
        style={{ animationDelay: "80ms" }}
        className="rise-in overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 print:hidden"
      >
        <table className="w-full text-left text-sm">
          <thead className="text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Room</th>
              <th className="px-4 py-3 font-medium">Floor</th>
              <th className="px-4 py-3 font-medium">Assigned to</th>
              <th className="px-4 py-3 font-medium">Schedule</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rooms === null && !error
              ? [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                    <td colSpan={6} className="px-4 py-3">
                      <div className="h-5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              : null}
            {rooms && rooms.length === 0 ? (
              <tr className="border-t border-slate-100 dark:border-slate-800">
                <td colSpan={6} className="px-4 py-12">
                  <div className="flex flex-col items-center gap-2 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-600 dark:bg-teal-950 dark:text-teal-400">
                      <DoorOpen size={24} />
                    </div>
                    <p className="font-medium">No rooms yet</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Click "Add room" to create the first one.
                    </p>
                  </div>
                </td>
              </tr>
            ) : null}
            {rooms?.map((room) => {
              const s = activeSchedule(room);
              return (
                <tr
                  key={room.id}
                  className="border-t border-slate-100 transition-colors duration-150 hover:bg-teal-50 dark:border-slate-800 dark:hover:bg-teal-950/40"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-emerald-500 text-white shadow-sm">
                        <DoorOpen size={15} />
                      </div>
                      <span className="font-medium">{room.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      F{room.floor}
                    </span>
                  </td>
                  <td className="px-4 py-3">{staffName(s?.assigned_to)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {s ? `${s.frequency}, ${s.window_start.slice(0, 5)} - ${s.window_end.slice(0, 5)}` : "-"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        room.is_active
                          ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
                          : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          room.is_active ? "animate-pulse bg-green-500" : "bg-slate-400"
                        }`}
                      />
                      {room.is_active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setQrRoom(room)}
                        className="rounded-lg border border-teal-300 p-2 text-teal-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-600 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 dark:border-teal-900 dark:text-teal-400 dark:hover:bg-teal-600 dark:hover:text-white"
                        aria-label="Show QR"
                      >
                        <QrCode size={16} />
                      </button>
                      <button
                        onClick={() => openEdit(room)}
                        className="rounded-lg border border-indigo-300 p-2 text-indigo-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-600 hover:bg-indigo-600 hover:text-white hover:shadow-md active:translate-y-0 dark:border-indigo-900 dark:text-indigo-400 dark:hover:bg-indigo-600 dark:hover:text-white"
                        aria-label="Edit"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => toggleActive(room)}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 ${
                          room.is_active
                            ? "border-red-300 text-red-600 hover:border-red-600 hover:bg-red-600 hover:text-white dark:border-red-900 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
                            : "border-emerald-300 text-emerald-600 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-600 dark:hover:text-white"
                        }`}
                      >
                        {room.is_active ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm print:hidden"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="rise-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-500 text-white shadow-lg shadow-teal-500/30">
                  <DoorOpen size={20} />
                </div>
                <h2 className="text-lg font-bold">
                  {editing === "new" ? "Add room" : `Edit ${editing.name}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <label className="col-span-2 text-sm font-medium">
                Name
                <input
                  required
                  className={inputClass}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label className="text-sm font-medium">
                Floor
                <input
                  required
                  type="number"
                  className={inputClass}
                  value={form.floor}
                  onChange={(e) => setForm({ ...form, floor: e.target.value })}
                />
              </label>
            </div>

            <label className="mt-3 block text-sm font-medium">
              Assigned staff
              <select
                className={inputClass}
                value={form.assignedTo}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
              >
                <option value="">No schedule</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-3 grid grid-cols-3 gap-3">
              <label className="text-sm font-medium">
                Frequency
                <select
                  className={inputClass}
                  value={form.frequency}
                  onChange={(e) =>
                    setForm({ ...form, frequency: e.target.value as "daily" | "weekly" })
                  }
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>
              <label className="text-sm font-medium">
                From
                <input
                  type="time"
                  className={inputClass}
                  value={form.windowStart}
                  onChange={(e) => setForm({ ...form, windowStart: e.target.value })}
                />
              </label>
              <label className="text-sm font-medium">
                To
                <input
                  type="time"
                  className={inputClass}
                  value={form.windowEnd}
                  onChange={(e) => setForm({ ...form, windowEnd: e.target.value })}
                />
              </label>
            </div>

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium transition-all duration-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 font-semibold text-white shadow-md shadow-teal-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : null}
                {busy ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {qrRoom ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm print:static print:bg-white print:p-0 print:backdrop-blur-none"
          onClick={() => setQrRoom(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rise-in w-full max-w-sm rounded-2xl bg-white p-6 text-center text-slate-900 shadow-2xl print:max-w-none print:rounded-none print:shadow-none"
          >
            <h2 className="text-xl font-bold">{qrRoom.name}</h2>
            <p className="text-sm text-slate-500">Floor {qrRoom.floor}</p>
            <div className="mt-4 flex justify-center">
              <div className="rounded-2xl border-2 border-teal-200 bg-white p-4 shadow-lg shadow-teal-500/10">
                <QRCodeSVG value={qrRoom.qr_token} size={220} />
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-400 print:hidden">Scan with the staff mobile app</p>
            <div className="mt-5 flex gap-2 print:hidden">
              <button
                onClick={() => window.print()}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 px-3 py-2 text-sm font-semibold text-white shadow-md shadow-teal-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              >
                <Printer size={16} /> Print
              </button>
              <button
                onClick={() => setConfirmRoom(qrRoom)}
                className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-medium text-amber-700 transition-all duration-200 hover:-translate-y-0.5 hover:bg-amber-500 hover:text-white hover:shadow-md"
              >
                New QR
              </button>
              <button
                onClick={() => setQrRoom(null)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm transition-all duration-200 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmRoom ? (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm print:hidden"
          onClick={() => setConfirmRoom(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rise-in w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <AlertTriangle size={24} />
            </div>
            <h2 className="mt-3 text-lg font-bold">Generate a new QR?</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              The old printed QR for {confirmRoom.name} will stop working.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setConfirmRoom(null)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium transition-all duration-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={() => regenerate(confirmRoom)}
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-red-500 px-3 py-2 text-sm font-semibold text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-60"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : null}
                Generate
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          key={toast.msg}
          className={`rise-in fixed bottom-4 right-4 z-[60] flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl print:hidden ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 size={18} className="text-emerald-500" />
          ) : (
            <AlertCircle size={18} className="text-red-500" />
          )}
          {toast.msg}
        </div>
      ) : null}
    </div>
  );
}