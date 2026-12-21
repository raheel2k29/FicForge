"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { isUserAdmin, loginAsAdminAsync, saveLocalAuthState } from "@/lib/authStore";
import { ShieldCheck, Lock, Key, ArrowRight, ArrowLeft, AlertTriangle, Eye, EyeOff } from "lucide-react";

export default function AdminLoginPage() {
  const [adminKey, setAdminKey] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [alreadyAdmin, setAlreadyAdmin] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store", credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && data.user && isUserAdmin(data.user)) {
          saveLocalAuthState(data.user, true);
          setAlreadyAdmin(true);
          window.location.replace("/admin");
        }
      })
      .catch(() => {});
  }, []);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKey.trim() || !password) {
      setError("Please enter both your Staff Email / Admin UID and Master Security Key.");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      await loginAsAdminAsync(adminKey.trim(), password);
      window.location.replace("/admin");
    } catch (err: any) {
      setError(err?.message || "Invalid Staff ID or Master Security Key.");
      setIsLoading(false);
    }
  };

  if (alreadyAdmin) {
    return (
      <div className="min-h-screen bg-[#030712] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-red-500 border-t-transparent mb-4" />
        <h2 className="text-xl font-black text-white mb-1.5">Authorized Staff Session Active</h2>
        <p className="text-xs text-slate-400">Taking you directly to Admin Governance Console...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#030712] text-white flex flex-col justify-between py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Security Grid Lines & Accent */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f29370f_1px,transparent_1px),linear-gradient(to_bottom,#1f29370f_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-red-600/10 blur-[120px] pointer-events-none" />

      {/* Top Bar */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between z-10">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Return to Public Site
        </Link>
        <span className="text-[10px] font-mono tracking-widest uppercase text-slate-500">
          SYS_GATEWAY :: v2.4-SECURE
        </span>
      </div>

      {/* Main Administrative Form Card */}
      <div className="max-w-md w-full mx-auto my-auto z-10">
        <div className="rounded-3xl border border-red-500/20 bg-slate-900/90 p-8 sm:p-10 shadow-2xl backdrop-blur-xl relative">
          
          {/* Header Icon */}
          <div className="flex flex-col items-center text-center space-y-3 mb-6">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-tr from-red-600/20 via-orange-500/10 to-transparent border border-red-500/30 flex items-center justify-center text-red-400 shadow-xl shadow-red-950/40">
              <ShieldCheck className="h-8 w-8 text-red-400" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-red-400 bg-red-500/10 border border-red-500/30 rounded-full px-3 py-1">
                RESTRICTED ACCESS
              </span>
              <h1 className="text-2xl font-black text-white mt-2.5 tracking-tight">
                Admin Console
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Enter your administrative credentials to access moderation and platform governance.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-bold text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleAdminAuth} className="space-y-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                Staff Email or Admin UID
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={adminKey}
                  onChange={(e) => setAdminKey(e.target.value)}
                  placeholder="direct@ficforge.org or admin@ficforge.org"
                  className="w-full h-11 rounded-xl border border-white/10 bg-[#020617] pl-10 pr-4 text-sm text-white placeholder-slate-600 outline-none focus:border-red-500 font-mono transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                Master Security Key
              </label>
              <div className="relative">
                <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="w-full h-11 rounded-xl border border-white/10 bg-[#020617] pl-10 pr-11 text-sm text-white placeholder-slate-600 outline-none focus:border-red-500 font-mono transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide security key" : "Show security key"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 disabled:opacity-60 text-sm font-black text-white shadow-lg shadow-red-950/50 transition-all flex items-center justify-center gap-2 cursor-pointer mt-4"
            >
              <span>{isLoading ? "Verifying Credentials..." : "Authenticate & Enter Console"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-5 pt-4 border-t border-white/10 text-center text-[11px] font-mono text-slate-500">
            Protected by HTTP-only JWT verification &amp; scrypt credential hashing.
          </p>

        </div>
      </div>

      {/* Footer Info */}
      <div className="max-w-4xl w-full mx-auto text-center text-xs text-slate-600 z-10">
        FicForge Administrative Infrastructure • All actions are audit-logged with timestamp & IP.
      </div>
    </div>
  );
}
