import { useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, Moon, Sparkles, Sun } from "lucide-react";
import { useAuth } from "../context/auth";

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  // Same storage key the Layout uses, so the choice is kept after login
  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
    setDark(next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    }
    setBusy(false);
  }

  const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white/70 py-3 pl-10 pr-3 text-slate-900 outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:bg-slate-950";

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 px-4 dark:bg-slate-950">
      {/* Background orbs and grid */}
      <div className="login-orb login-orb-a" />
      <div className="login-orb login-orb-b" />
      <div className="login-orb login-orb-c" />
      <div className="login-grid" />

      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="absolute right-5 top-5 z-10 flex items-center gap-2 rounded-full border border-slate-300 bg-white/70 px-4 py-2 text-sm font-medium text-slate-700 backdrop-blur transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-500 hover:text-teal-600 hover:shadow-md dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:text-teal-400"
      >
        {dark ? <Sun size={16} /> : <Moon size={16} />}
        {dark ? "Light" : "Dark"}
      </button>

      <div className="login-border relative w-full max-w-sm rounded-3xl p-[3px]">
        <form
          onSubmit={handleSubmit}
          className="relative rounded-3xl bg-white/90 p-8 backdrop-blur-xl dark:bg-slate-900/90"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 text-white shadow-lg shadow-teal-500/40">
            <Sparkles size={26} />
          </div>

          <h1 className="mt-5 text-center text-2xl font-bold text-slate-900 dark:text-slate-100">
            Cleaning Plan Manager
          </h1>
          <p className="mt-1 text-center text-sm text-slate-500 dark:text-slate-400">
            Admin dashboard sign in
          </p>

          <label className="mt-7 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Email
            <div className="relative mt-1">
              <Mail
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </label>

          <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Password
            <div className="relative mt-1">
              <Lock
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-teal-500"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {error ? (
            <p className="login-shake mt-4 flex items-center gap-2 rounded-xl border border-red-300 bg-red-100 px-3 py-2.5 text-sm font-medium text-red-700 shadow-sm shadow-red-500/20 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
              <AlertCircle size={18} className="shrink-0" />
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-3 font-semibold text-white shadow-lg shadow-teal-500/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-teal-600 hover:to-emerald-600 hover:shadow-xl hover:shadow-teal-500/40 active:translate-y-0 disabled:pointer-events-none disabled:opacity-70"
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : null}
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}