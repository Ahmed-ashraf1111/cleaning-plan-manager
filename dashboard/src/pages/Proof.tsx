import { useCallback, useEffect, useState } from "react";
import { Download, FileText, Search } from "lucide-react";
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

const PAGE_SIZE = 15;

// Turn a yyyy-mm-dd value from the date input into a full ISO datetime
function toIso(date: string, endOfDay: boolean) {
  const time = endOfDay ? "23:59:59.999" : "00:00:00.000";
  return new Date(`${date}T${time}`).toISOString();
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
}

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
  const [toast, setToast] = useState("");

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(""), 3000);
  }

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
        showToast(e instanceof ApiError ? e.message : "Failed to load filters");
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
      showToast(e instanceof ApiError ? e.message : "Export failed");
    } finally {
      setExporting("");
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const inputClass =
    "w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Proof Trail
        </h1>
        <div className="flex gap-2">
          <button
            onClick={() => exportProof("pdf")}
            disabled={exporting !== ""}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-sm font-medium text-white shadow-md shadow-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-600 hover:to-violet-600 hover:shadow-lg active:translate-y-0 disabled:opacity-50"
          >
            <FileText size={16} />
            {exporting === "pdf" ? "Exporting..." : "Export PDF"}
          </button>
          <button
            onClick={() => exportProof("csv")}
            disabled={exporting !== ""}
            className="inline-flex items-center gap-2 rounded-lg border border-teal-300 px-3 py-2 text-sm font-medium text-teal-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-600 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:opacity-50 dark:border-teal-900 dark:text-teal-400 dark:hover:bg-teal-600 dark:hover:text-white"
          >
            <Download size={16} />
            {exporting === "csv" ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <select
          className={inputClass}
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

        <select
          className={inputClass}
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
          <Search size={16} />
          Clear filters
        </button>
      </div>

      {/* Scans table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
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
                <td colSpan={5} className="px-4 py-8 text-center text-red-600">
                  {error}
                  <button onClick={loadScans} className="ml-3 underline">
                    Retry
                  </button>
                </td>
              </tr>
            ) : null}

            {!loading && !error && data && data.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No cleanings found for these filters.
                </td>
              </tr>
            ) : null}

            {!loading && !error && data
              ? data.items.map((scan) => {
                  const list = scan.checklist ?? [];
                  const done = list.filter((c) => c.checked).length;
                  return (
                    <tr key={scan.id} className="border-t border-slate-200 dark:border-slate-800 transition-colors duration-150 hover:bg-teal-50 dark:hover:bg-teal-950/40">
                      <td className="px-4 py-3">
                        {scan.rooms?.name ?? "-"}
                        {scan.rooms?.floor !== undefined ? (
                          <span className="ml-1 text-slate-500">(floor {scan.rooms.floor})</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">{scan.profiles?.name ?? "-"}</td>
                      <td className="px-4 py-3">{formatDate(scan.scanned_at)}</td>
                      <td className="px-4 py-3">
                        {list.length > 0 ? `${done}/${list.length}` : "-"}
                      </td>
                      <td className="px-4 py-3">
                        {scan.photo_url ? (
                          <a
                            href={scan.photo_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-600 hover:underline"
                          >
                            <img
                              src={scan.photo_url}
                              alt="Cleaning proof"
                              className="h-10 w-10 rounded object-cover"
                            />
                          </a>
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
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:pointer-events-none disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= totalPages}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:pointer-events-none disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {/* Missed cleanings */}
      <div>
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Missed cleanings
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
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
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    Nothing missed.
                  </td>
                </tr>
              ) : (
                missed.map((item) => (
                  <tr
                    key={`${item.scheduleId}-${item.date}`}
                    className="border-t border-slate-200 dark:border-slate-800 transition-colors duration-150 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <td className="px-4 py-3">
                      {item.room} (floor {item.floor})
                    </td>
                    <td className="px-4 py-3">{item.staff ?? "-"}</td>
                    <td className="px-4 py-3">
                      {item.windowStart.slice(0, 5)} - {item.windowEnd.slice(0, 5)}
                    </td>
                    <td className="px-4 py-3">{item.date}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {toast ? (
        <div className="fixed bottom-4 right-4 z-[60] rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-3 text-sm text-white dark:text-slate-900 shadow-lg">
          {toast}
        </div>
      ) : null}
    </div>
  );
}