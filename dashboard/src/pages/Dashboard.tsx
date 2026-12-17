import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  RefreshCw,
  SprayCan,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/auth";
import LiveFeed from "../components/LiveFeed";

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

function useCountUp(target: number, duration = 800) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

type CardProps = {
  label: string;
  value: number;
  tone: string;
  icon: LucideIcon;
  iconBg: string;
  alert?: boolean;
  delay: number;
};

function Card({ label, value, tone, icon: Icon, iconBg, alert, delay }: CardProps) {
  const shown = useCountUp(value);
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className={`rise-in group relative overflow-hidden rounded-2xl border bg-white p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl dark:bg-slate-900 ${
        alert
          ? "border-red-300 hover:shadow-red-500/20 dark:border-red-900"
          : "border-slate-200 hover:border-teal-400 hover:shadow-teal-500/10 dark:border-slate-800 dark:hover:border-teal-700"
      }`}
    >
      <div
        className={`absolute inset-x-0 top-0 h-1 opacity-60 transition-opacity duration-300 group-hover:opacity-100 ${
          alert
            ? "bg-gradient-to-r from-red-500 to-orange-400"
            : "bg-gradient-to-r from-teal-500 to-emerald-400"
        }`}
      />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <p
            className={`mt-2 origin-left text-4xl font-bold transition-transform duration-300 group-hover:scale-105 ${tone}`}
          >
            {shown}
          </p>
        </div>
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-md ${iconBg} ${
            alert ? "animate-pulse" : ""
          }`}
        >
          <Icon size={20} />
        </div>
      </div>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-900" />
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="h-5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-8 animate-pulse rounded bg-slate-100 dark:bg-slate-800/60" />
      ))}
    </div>
  );
}

type TableProps = {
  title: string;
  rows: Entry[];
  showDate: boolean;
  danger?: boolean;
  delay: number;
};

function EntryTable({ title, rows, showDate, danger, delay }: TableProps) {
  return (
    <section
      style={{ animationDelay: `${delay}ms` }}
      className="rise-in rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between px-5 py-4">
        <h2 className="font-semibold">{title}</h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            rows.length === 0
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
              : danger
                ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
          }`}
        >
          {rows.length}
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 pb-8 pt-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
            <CheckCircle2 size={26} />
          </div>
          <p className="font-medium text-slate-800 dark:text-slate-200">All clear</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No rooms in this list right now.
          </p>
        </div>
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
                <tr
                  key={`${r.scheduleId}-${r.date ?? i}`}
                  className={`border-t border-slate-100 transition-colors duration-150 dark:border-slate-800 ${
                    danger
                      ? "hover:bg-red-50 dark:hover:bg-red-950/30"
                      : "hover:bg-teal-50 dark:hover:bg-teal-950/40"
                  }`}
                >
                  <td className="px-5 py-2 font-medium">{r.room}</td>
                  <td className="px-5 py-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      F{r.floor}
                    </span>
                  </td>
                  <td className="px-5 py-2">{r.staff}</td>
                  <td className="px-5 py-2 tabular-nums">
                    {r.windowStart} - {r.windowEnd}
                  </td>
                  {showDate ? <td className="px-5 py-2 tabular-nums">{r.date}</td> : null}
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
  const { user } = useAuth();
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

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="rise-in flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            Welcome back{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{today}</p>
        </div>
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
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-950 dark:text-red-400">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis ? (
          <>
            <Card
              label="Cleanings today"
              value={kpis.cleaningsToday}
              tone="text-teal-600 dark:text-teal-400"
              icon={SprayCan}
              iconBg="bg-gradient-to-br from-teal-500 to-emerald-500"
              delay={0}
            />
            <Card
              label="Overdue now"
              value={kpis.overdue}
              tone="text-red-600 dark:text-red-400"
              icon={AlertTriangle}
              iconBg="bg-gradient-to-br from-red-500 to-orange-500"
              alert={kpis.overdue > 0}
              delay={80}
            />
            <Card
              label="Staff on duty"
              value={kpis.staffOnDuty}
              tone="text-slate-900 dark:text-slate-100"
              icon={Users}
              iconBg="bg-gradient-to-br from-indigo-500 to-violet-500"
              delay={160}
            />
            <Card
              label="Active rooms"
              value={kpis.totalRooms}
              tone="text-slate-900 dark:text-slate-100"
              icon={DoorOpen}
              iconBg="bg-gradient-to-br from-sky-500 to-cyan-500"
              delay={240}
            />
          </>
        ) : loading ? (
          [0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)
        ) : null}
      </div>
      <LiveFeed onNewScan={load} />
      {report ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <EntryTable title="Overdue rooms" rows={report.overdue} showDate={false} danger delay={320} />
          <EntryTable title="Missed (last 7 days)" rows={report.missed} showDate delay={400} />
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <TableSkeleton />
          <TableSkeleton />
        </div>
      ) : null}
    </div>
  );
}