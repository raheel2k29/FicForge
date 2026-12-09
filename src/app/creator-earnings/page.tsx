"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WriterAuthGate from "@/components/WriterAuthGate";
import CreatorStudioHeader from "@/components/CreatorStudioHeader";
import { useStudioI18n } from "@/lib/studioI18n";
import { syncServerSession } from "@/lib/authStore";
import {
  Sparkles,
  DollarSign,
  Clock,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Wallet,
} from "lucide-react";

interface EarningItem {
  id: string;
  amountSparks: number;
  purchasedUsed?: number;
  bonusUsed?: number;
  creatorUsd: number;
  clearsAt?: string | null;
  clearedAt?: string | null;
  type: string;
  note?: string | null;
  createdAt: string;
}

function getEarningClearingStatus(item: EarningItem) {
  if (item.clearedAt) {
    return { cleared: true, text: "Cleared ✓" };
  }
  if (item.clearsAt) {
    const diffMs = new Date(item.clearsAt).getTime() - Date.now();
    if (diffMs <= 0) return { cleared: true, text: "Cleared ✓" };
    const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    const dateLabel = new Date(item.clearsAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    return { cleared: false, text: `Clears ${dateLabel} (${daysLeft}d left)` };
  }
  return { cleared: false, text: "7-Day Holding" };
}

export default function CreatorEarningsPage() {
  const { dir, t } = useStudioI18n();
  const [loading, setLoading] = useState(true);
  const [clearedUsd, setClearedUsd] = useState(0);
  const [pendingUsd, setPendingUsd] = useState(0);
  const [earnedSparks, setEarnedSparks] = useState(0);
  const [totalEarnedSparks, setTotalEarnedSparks] = useState(0);
  const [thresholdUsd, setThresholdUsd] = useState(50);
  const [recentEarnings, setRecentEarnings] = useState<EarningItem[]>([]);

  const [convertUsd, setConvertUsd] = useState("");
  const [converting, setConverting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadVault = async () => {
    try {
      const res = await fetch("/api/creator-vault", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && data.vault) {
        setClearedUsd(data.vault.clearedBalanceUsd || 0);
        setPendingUsd(data.vault.pendingHoldingUsd || 0);
        setThresholdUsd(data.vault.thresholdUsd || 50);
        setEarnedSparks(data.wallet?.earnedSparks || 0);
        setTotalEarnedSparks(data.wallet?.totalEarnedSparks || 0);
        setRecentEarnings(data.recentEarnings || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVault();
  }, []);

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const num = Number(convertUsd);
    if (!Number.isFinite(num) || num < 1) {
      setFeedback({ type: "error", message: "Minimum conversion is $1.00 USD (100 Sparks)." });
      return;
    }

    setConverting(true);
    try {
      const res = await fetch("/api/creator-vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CONVERT_TO_SPARKS", amountUsd: num }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFeedback({ type: "error", message: data?.message || "Conversion failed." });
        return;
      }
      setConvertUsd("");
      setFeedback({ type: "success", message: data.message });
      await Promise.all([loadVault(), syncServerSession()]);
    } catch {
      setFeedback({ type: "error", message: "Network error during conversion." });
    } finally {
      setConverting(false);
    }
  };

  const progressPct = Math.min(100, Math.round((clearedUsd / thresholdUsd) * 100));
  const previewSparks = Math.max(0, Math.round((Number(convertUsd) || 0) * 100));

  return (
    <WriterAuthGate
      title="Sign In to View Creator Earnings"
      description="Sign in to your FicForge author account to track your Sparks earnings, payout thresholds, and reader support activity."
    >
      <div dir={dir} className="min-h-screen bg-[#050B16] text-white">
        <CreatorStudioHeader currentTab="earnings" />
        <div className="max-w-[1180px] mx-auto py-10 px-4 sm:px-6 space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 rounded-full px-3.5 py-1.5">
                <TrendingUp className="h-3.5 w-3.5" /> {t("navEarnings")}
              </span>
              <h1 className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                {t("earningsPageTitle")}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {t("earningsPageSubtitle")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start">
              <Link
                href="/wallet"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs font-black text-amber-300 hover:bg-amber-500/20 transition-all"
              >
                <Wallet className="h-4 w-4" /> My Sparks Wallet
              </Link>
              <Link
                href="/my-stories"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-4 py-3 text-xs font-black text-white hover:bg-slate-800 transition-all"
              >
                <ArrowLeft className="h-4 w-4" /> {t("navStories")}
              </Link>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
                feedback.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/15 text-rose-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-6 space-y-2 shadow-xl">
              <span className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-bold">
                Cleared Balance (Ready to Cash Out)
              </span>
              <div className="text-3xl font-black text-white">
                {loading ? "..." : `$${clearedUsd.toFixed(2)} USD`}
              </div>
              <p className="text-xs text-slate-400">
                Withdraw via PayPal at ${thresholdUsd}+ or convert to spendable Sparks anytime from $1.00.
              </p>
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-slate-900/80 p-6 space-y-2 shadow-xl">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                7-Day Auto-Clearing Buffer
              </span>
              <div className="text-3xl font-black text-white">
                {loading ? "..." : `$${pendingUsd.toFixed(2)} USD`}
              </div>
              <p className="text-xs text-slate-400">
                Automatically moves to Cleared Balance 7 days after each tip or Fast Pass unlock.
              </p>
            </div>

            <div className="rounded-2xl border border-purple-500/30 bg-slate-900/80 p-6 space-y-2 shadow-xl">
              <span className="text-xs font-mono uppercase tracking-wider text-purple-400 font-bold">
                Lifetime Earned Sparks
              </span>
              <div className="text-3xl font-black text-white flex items-center gap-2">
                <Sparkles className="h-6 w-6 text-amber-400" />
                {loading ? "..." : totalEarnedSparks.toLocaleString()}
              </div>
              <p className="text-xs text-slate-400">
                Isolated Vault Sparks pool: {earnedSparks.toLocaleString()} ⚡ (kept separate from reader spending).
              </p>
            </div>
          </div>

          {/* Payout Threshold Progress */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-white">PayPal Payout Eligibility</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Minimum cashout threshold is ${thresholdUsd.toFixed(2)} USD cleared balance. Scheduled batches run on the 1st and 15th of each month.
                </p>
              </div>
              <Link
                href="/withdraw-funds"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-5 py-3 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all shrink-0"
              >
                <DollarSign className="h-4 w-4" />
                <span>Manage Withdrawals</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-300">
                  Cleared Progress: ${clearedUsd.toFixed(2)} / ${thresholdUsd.toFixed(2)}
                </span>
                <span className="text-emerald-400 font-bold">{progressPct}%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-800 overflow-hidden border border-white/5">
                <div
                  className="h-full bg-gradient-to-r from-[#F97316] to-emerald-500 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-4 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400">Revenue Split</span>
                <strong className="text-emerald-400">82% Creator / 18% Platform</strong>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400">Payout Schedule</span>
                <strong className="text-white">1st &amp; 15th Monthly</strong>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/70 border border-white/5 flex items-center justify-between">
                <span className="text-slate-400">Auto-Clearing</span>
                <strong className="text-indigo-300">7 Days After Earning</strong>
              </div>
            </div>
          </div>

          {/* Optional Instant Conversion to Spendable Sparks */}
          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-indigo-300">
                <ArrowLeftRight className="h-3.5 w-3.5" /> Instant Wallet Conversion
              </span>
              <h3 className="text-lg font-black text-white">
                Convert Cleared Vault USD into Spendable Reader Sparks
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Below the $50 PayPal threshold or want to spend your earnings on FicForge? Transfer cleared USD into your spendable wallet at <strong className="text-amber-300">$1.00 = 100 Sparks</strong> (minimum $1.00).
              </p>
            </div>

            <form onSubmit={handleConvert} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="relative">
                <span className="absolute left-3.5 top-3 text-xs font-mono font-bold text-slate-400">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={clearedUsd || undefined}
                  value={convertUsd}
                  onChange={(e) => setConvertUsd(e.target.value)}
                  placeholder={`Max ${clearedUsd.toFixed(2)}`}
                  disabled={clearedUsd < 1 || converting}
                  className="w-full sm:w-40 rounded-xl border border-white/15 bg-slate-950/80 pl-7 pr-3 py-2.5 text-xs font-mono text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none disabled:opacity-50"
                />
              </div>
              <button
                type="submit"
                disabled={clearedUsd < 1 || converting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg disabled:opacity-50 cursor-pointer"
              >
                {converting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowLeftRight className="h-3.5 w-3.5" />}
                <span>Convert {previewSparks > 0 ? `(+${previewSparks} ⚡)` : "to Sparks"}</span>
              </button>
            </form>
          </div>

          {/* Recent Creator Support & Fast Pass Earnings */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">Recent Creator Earnings Activity</h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Live Ledger &amp; Clearing Schedule
              </span>
            </div>

            {recentEarnings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-white/5 rounded-xl bg-slate-950/50">
                No Sparks tips or Fast Pass unlocks recorded yet. Publish Original Fiction or share your profile on Support Creator to start earning!
              </div>
            ) : (
              <div className="divide-y divide-white/5 text-xs">
                {recentEarnings.map((e) => {
                  const status = getEarningClearingStatus(e);
                  return (
                    <div key={e.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-white">{e.note || e.type}</strong>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                              status.cleared
                                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                                : "bg-amber-500/15 border-amber-500/35 text-amber-300"
                            }`}
                          >
                            {status.text}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {new Date(e.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-left sm:text-right font-mono shrink-0">
                        <span className="block text-amber-400 font-bold">+{e.amountSparks} ⚡</span>
                        <span className="block text-emerald-400 text-[11px]">+${e.creatorUsd.toFixed(2)} USD (82%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </WriterAuthGate>
  );
}
