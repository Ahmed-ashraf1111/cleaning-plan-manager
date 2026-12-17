import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  Filter,
  Loader2,
  X,
} from "lucide-react";
import { api, apiBlob, ApiError } from "../lib/api";

type RoomOption = { id: string; name: string; floor: number | string };
type StaffOption = { id: string; name: string; role: string };

type ScanItem = {
  id: string;
  room_id: string;
  user_id: string;
  scanned_at: string;
  synced_at: string | null;
  checklist: { label: string; checked: boolean }[] | null;
  photo_url: string | null;
  rooms?: { name: string; floor: number | string } | null;
  profiles?: { name: string } | null;
};

type ScansResponse = {
  items: ScanItem[];
  page: number;
  limit: number;
  total: number;
};

type MissedItem = {
  scheduleId: string;
  roomId: string;
  room: string;
  floor: number | string;
  staff: string | null;
  windowStart: string;
  windowEnd: string;
  date: string;
};

type OverdueResponse = {
  overdue: unknown[];
  missed: MissedItem[];
};

type ToastState = { msg: string; type: "success" | "error" } | null;

const PAGE_SIZE = 15;

// Turn a yyyy-mm-dd value from the date input into a full ISO datetime
function toIso(date: string, endOfDay: boolean) {
  const time = endOfDay ? "23:59:59.999" : "00:00:00.000";
  return new Date(`${date}T${time}`).toISOString();
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
}

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-all duration-200 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

export default function Proof() {
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);

  const [roomId, setRoomId] = useState("");
  const [userId, setUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<ScansResponse | null>(null);
  const [missed, setMissed] = useState<MissedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState("");
  const [toast, setToast] = useState<ToastState>(null);
  const [preview, setPreview] = useState<ScanItem | null>(null);

  function showToast(msg: string, type: "success" | "error" = "success") {
    setToast({ msg, type });
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPreview(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Build the query string used by both the list and the export
  function buildFilters(withPaging: boolean) {
    const params = new URLSearchParams();
    if (roomId) params.set("roomId", roomId);
    if (userId) params.set("userId", userId);
    if (from) params.set("from", toIso(from, false));
    if (to) params.set("to", toIso(to, true));
    if (withPaging) {
      params.set("page", String(page));
      params.set("limit", String(PAGE_SIZE));
    }
    return params;
  }

  const loadScans = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (roomId) params.set("roomId", roomId);
      if (userId) params.set("userId", userId);
      if (from) params.set("from", toIso(from, false));
      if (to) params.set("to", toIso(to, true));
      params.set("page", String(page));
      params.set("limit", String(PAGE_SIZE));

      const result = await api<ScansResponse>(`/scans?${params.toString()}`);
      setData(result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load scans");
    } finally {
      setLoading(false);
    }
  }, [roomId, userId, from, to, page]);

  // Rooms and staff for the filter dropdowns, plus the missed list
  useEffect(() => {
    async function loadStatic() {
      try {
        const [roomList, staffList, overdue] = await Promise.all([
          api<RoomOption[]>("/rooms"),
          api<StaffOption[]>("/staff"),
          api<OverdueResponse>("/reports/overdue"),
        ]);
        setRooms(roomList);
        setStaff(staffList);
        setMissed(overdue.missed ?? []);
      } catch (e) {
        showToast(e instanceof ApiError ? e.message : "Failed to load filters", "error");
      }
    }
    loadStatic();
  }, []);

  useEffect(() => {
    loadScans();
  }, [loadScans]);

  function changeFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }

  function clearFilters() {
    setRoomId("");
    setUserId("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  async function exportProof(format: "pdf" | "csv") {
    setExporting(format);
    try {
      const params = buildFilters(false);
      params.set("format", format);
      const blob = await apiBlob(`/reports/proof?${params.toString()}`);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `proof-trail.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      showToast(`${format.toUpperCase()} exported`);
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : "Export failed", "error");
    } finally {
      setExporting("");
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <div className="rise-in flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Proof Trail</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Every verified cleaning, with photo evidence and export.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => exportProof("pdf")}
            disabled={exporting !== ""}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-sm font-medium text-white shadow-md shadow-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-600 hover:to-violet-600 hover:shadow-lg active:translate-y-0 disabled:opacity-50"
          >
            {exporting === "pdf" ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
            {exporting === "pdf" ? "Exporting..." : "Export PDF"}
          </button>
          <button
            onClick={() => exportProof("csv")}
            disabled={exporting !== ""}
            className="inline-flex items-center gap-2 rounded-lg border border-teal-300 px-3 py-2 text-sm font-medium text-teal-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-600 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:opacity-50 dark:border-teal-900 dark:text-teal-400 dark:hover:bg-teal-600 dark:hover:text-white"
          >
            {exporting === "csv" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            {exporting === "csv" ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{ animationDelay: "80ms" }}
        className="rise-in grid items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="block text-xs text-slate-500 dark:text-slate-400">
          Room
          <select
            className={`${inputClass} mt-1`}
            value={roomId}
            onChange={(e) => changeFilter(setRoomId, e.target.value)}
          >
            <option value="">All rooms</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-slate-500 dark:text-slate-400">
          Staff
          <select
            className={`${inputClass} mt-1`}
            value={userId}
            onChange={(e) => changeFilter(setUserId, e.target.value)}
          >
            <option value="">All staff</option>
            {staff.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-slate-500 dark:text-slate-400">
          From
          <input
            type="date"
            className={`${inputClass} mt-1`}
            value={from}
            onChange={(e) => changeFilter(setFrom, e.target.value)}
          />
        </label>
        <label className="block text-xs text-slate-500 dark:text-slate-400">
          To
          <input
            type="date"
            className={`${inputClass} mt-1`}
            value={to}
            onChange={(e) => changeFilter(setTo, e.target.value)}
          />
        </label>

        <button
          onClick={clearFilters}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-red-600 hover:bg-red-600 hover:text-white hover:shadow-md active:translate-y-0 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
        >
          <Filter size={16} />
          Clear filters
        </button>
      </div>

      {/* Scans table */}
      <div
        style={{ animationDelay: "160ms" }}
        className="rise-in overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <tr>
              <th className="px-4 py-3 font-medium">Room</th>
              <th className="px-4 py-3 font-medium">Staff</th>
              <th className="px-4 py-3 font-medium">Scanned at</th>
              <th className="px-4 py-3 font-medium">Checklist</th>
              <th className="px-4 py-3 font-medium">Photo</th>
            </tr>
          </thead>
          <tbody className="text-slate-800 dark:text-slate-200">
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-t border-slate-200 dark:border-slate-800">
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                      </td>
                    ))}
                  </tr>
                ))
              : null}

            {!loading && error ? (
              <tr>
                <td colSpan={5} className="px-4 py-10">
                  <div className="flex flex-col items-center gap-2 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                      <AlertCircle size={24} />
                    </div>
                    <p className="font-medium text-red-600 dark:text-red-400">{error}</p>
                    <button
                      onClick={loadScans}
                      className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-600 transition-all duration-200 hover:bg-red-600 hover:text-white dark:border-red-900 dark:text-red-400"
                    >
                      Retry
                    </button>
                  </div>
                </td>
              </tr>
            ) : null}

            {!loading && !error && data && data.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12">
                  <div className="flex flex-col items-center gap-2 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-600 dark:bg-teal-950 dark:text-teal-400">
                      <ClipboardList size={24} />
                    </div>
                    <p className="font-medium">No cleanings found</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Try changing or clearing the filters.
                    </p>
                  </div>
                </td>
              </tr>
            ) : null}

            {!loading && !error && data
              ? data.items.map((scan) => {
                  const list = scan.checklist ?? [];
                  const done = list.filter((c) => c.checked).length;
                  const allDone = list.length > 0 && done === list.length;
                  const staffName = scan.profiles?.name ?? "-";
                  return (
                    <tr
                      key={scan.id}
                      className="border-t border-slate-200 transition-colors duration-150 hover:bg-teal-50 dark:border-slate-800 dark:hover:bg-teal-950/40"
                    >
                      <td className="px-4 py-3">
                        <span className="font-medium">{scan.rooms?.name ?? "-"}</span>
                        {scan.rooms?.floor !== undefined && scan.rooms?.floor !== null ? (
                          <span className="ml-2 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            F{scan.rooms.floor}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-xs font-bold text-white">
                            {staffName.charAt(0).toUpperCase()}
                          </div>
                          {staffName}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{formatDate(scan.scanned_at)}</td>
                      <td className="px-4 py-3">
                        {list.length > 0 ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              allDone
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                            }`}
                          >
                            {done}/{list.length}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {scan.photo_url ? (
                          <button
                            onClick={() => setPreview(scan)}
                            className="block rounded-lg transition-all duration-200 hover:scale-110 hover:shadow-lg"
                            aria-label="Open photo"
                          >
                            <img
                              src={scan.photo_url}
                              alt="Cleaning proof"
                              className="h-10 w-10 rounded-lg object-cover"
                            />
                          </button>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  );
                })
              : null}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {data && data.total > 0 ? (
        <div className="flex items-center justify-between text-sm text-slate-600 dark:text-slate-300">
          <span>
            Page {data.page} of {totalPages} ({data.total} total)
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700"
            >
              <ChevronLeft size={16} /> Previous
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= totalPages}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 dark:border-slate-700"
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      ) : null}

      {/* Missed cleanings */}
      <div style={{ animationDelay: "240ms" }} className="rise-in">
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Missed cleanings
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-medium">Room</th>
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium">Window</th>
                <th className="px-4 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="text-slate-800 dark:text-slate-200">
              {missed.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10">
                    <div className="flex flex-col items-center gap-2 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                        <CheckCircle2 size={24} />
                      </div>
                      <p className="font-medium">Nothing missed</p>
                    </div>
                  </td>
                </tr>
              ) : (
                missed.map((item) => (
                  <tr
                    key={`${item.scheduleId}-${item.date}`}
                    className="border-t border-slate-200 transition-colors duration-150 hover:bg-red-50 dark:border-slate-800 dark:hover:bg-red-950/30"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <CalendarX size={16} className="text-red-500" />
                        <span className="font-medium">{item.room}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          F{item.floor}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">{item.staff ?? "-"}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {item.windowStart.slice(0, 5)} - {item.windowEnd.slice(0, 5)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{item.date}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Photo lightbox */}
      {preview && preview.photo_url ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setPreview(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rise-in w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between px-5 py-3">
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {preview.rooms?.name ?? "Cleaning proof"}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {preview.profiles?.name ?? "-"} - {formatDate(preview.scanned_at)}
                </p>
              </div>
              <button
                onClick={() => setPreview(null)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            </div>
            <img
              src={preview.photo_url}
              alt="Cleaning proof"
              className="max-h-[70vh] w-full bg-slate-100 object-contain dark:bg-slate-950"
            />
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          key={toast.msg}
          className={`rise-in fixed bottom-4 right-4 z-[60] flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl ${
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