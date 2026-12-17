import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../lib/api";

type Kpis = {
  cleaningsToday: number;
  overdue: number;
  staffOnDuty: number;
  totalRooms: number;
};

type Entry = {
  scheduleId: string;
  room: string;
  floor: number;
  staff: string;
  windowStart: string;
  windowEnd: string;
  date?: string;
};

type Overdue = { overdue: Entry[]; missed: Entry[] };

function Card({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-teal-500/10 hover:border-teal-400 dark:hover:border-teal-700">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-500 to-emerald-400 opacity-60 transition-opacity duration-300 group-hover:opacity-100" />
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-2 text-4xl font-bold transition-transform duration-300 group-hover:scale-105 origin-left ${tone}`}>{value}</p>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="h-24 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900" />
  );
}

function EntryTable({ title, rows, showDate }: { title: string; rows: Entry[]; showDate: boolean }) {
  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <h2 className="px-5 py-4 font-semibold">{title} ({rows.length})</h2>
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-slate-500 dark:text-slate-400">Nothing here.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2 font-medium">Room</th>
                <th className="px-5 py-2 font-medium">Floor</th>
                <th className="px-5 py-2 font-medium">Staff</th>
                <th className="px-5 py-2 font-medium">Window</th>
                {showDate ? <th className="px-5 py-2 font-medium">Date</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.scheduleId}-${r.date ?? i}`} className="border-t border-slate-100 dark:border-slate-800 transition-colors duration-150 hover:bg-teal-50 dark:hover:bg-teal-950/40">
                  <td className="px-5 py-2 font-medium">{r.room}</td>
                  <td className="px-5 py-2">{r.floor}</td>
                  <td className="px-5 py-2">{r.staff}</td>
                  <td className="px-5 py-2">{r.windowStart} - {r.windowEnd}</td>
                  {showDate ? <td className="px-5 py-2">{r.date}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function Dashboard() {
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [report, setReport] = useState<Overdue | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [k, o] = await Promise.all([
        api<Kpis>("/reports/kpis"),
        api<Overdue>("/reports/overdue"),
      ]);
      setKpis(k);
      setReport(o);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-teal-300 px-3 py-2 text-sm font-medium text-teal-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-600 hover:bg-teal-600 hover:text-white hover:shadow-md active:translate-y-0 disabled:opacity-60 dark:border-teal-900 dark:text-teal-400 dark:hover:bg-teal-600 dark:hover:text-white"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 dark:bg-red-950 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis ? (
          <>
            <Card label="Cleanings today" value={kpis.cleaningsToday} tone="text-teal-600 dark:text-teal-400" />
            <Card label="Overdue now" value={kpis.overdue} tone="text-red-600 dark:text-red-400" />
            <Card label="Staff on duty" value={kpis.staffOnDuty} tone="text-slate-900 dark:text-slate-100" />
            <Card label="Active rooms" value={kpis.totalRooms} tone="text-slate-900 dark:text-slate-100" />
          </>
        ) : loading ? (
          [0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)
        ) : null}
      </div>

      {report ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <EntryTable title="Overdue rooms" rows={report.overdue} showDate={false} />
          <EntryTable title="Missed (last 7 days)" rows={report.missed} showDate />
        </div>
      ) : null}
    </div>
  );
}