import { useCallback, useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";

type FeedScan = {
  id: string;
  scanned_at: string;
  rooms: { name: string; floor: number } | null;
  profiles: { name: string } | null;
};

type Props = {
  onNewScan: () => void;
};

export default function LiveFeed({ onNewScan }: Props) {
  const [items, setItems] = useState<FeedScan[]>([]);
  const [newId, setNewId] = useState("");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await api<{ items: FeedScan[] }>("/scans?page=1&limit=5");
      setItems(data.items);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const start = async () => {
      // Realtime needs the user token so row level security lets the admin see new rows
      const { data } = await supabase.auth.getSession();
      await supabase.realtime.setAuth(data.session?.access_token);
      if (cancelled) return;

      channel = supabase
        .channel(`scans-feed-${Date.now()}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "scans" },
          (payload) => {
            setNewId(String(payload.new.id));
            load();
            onNewScan();
          },
        )
        .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    };

    load();
    start();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [load, onNewScan]);

  return (
    <section className="rise-in overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all duration-300 hover:border-teal-400 hover:shadow-xl hover:shadow-teal-500/10 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-700">
      <div className="flex items-center justify-between px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Radio size={18} className="text-teal-600 dark:text-teal-400" />
          Live activity
        </h2>
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span
            className={`h-2 w-2 rounded-full ${
              connected ? "animate-pulse bg-emerald-500" : "bg-slate-400"
            }`}
          />
          {connected ? "Live" : "Connecting..."}
        </span>
      </div>

      {error ? <p className="px-5 pb-4 text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      {!error && items.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-slate-500 dark:text-slate-400">No scans yet.</p>
      ) : null}

      <ul>
        {items.map((scan) => (
          <li
            key={scan.id}
            className={`flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm transition-colors duration-200 hover:bg-teal-50 dark:border-slate-800 dark:hover:bg-teal-950/40 ${
              scan.id === newId ? "rise-in bg-teal-50 dark:bg-teal-950/40" : ""
            }`}
          >
            <div>
              <p className="font-medium">{scan.rooms?.name ?? "Unknown room"}</p>
              <p className="text-slate-500 dark:text-slate-400">
                {scan.profiles?.name ?? "Unknown staff"}
              </p>
            </div>
            <p className="tabular-nums text-slate-500 dark:text-slate-400">
              {new Date(scan.scanned_at).toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}