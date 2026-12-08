"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WriterAuthGate from "@/components/WriterAuthGate";
import CreatorStudioHeader from "@/components/CreatorStudioHeader";
import { useStudioI18n } from "@/lib/studioI18n";
import {
  Sparkles,
  DollarSign,
  Clock,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

interface EarningItem {
  id: string;
  amountSparks: number;
  creatorUsd: number;
  type: string;
  note?: string | null;
  createdAt: string;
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

  useEffect(() => {
    fetch("/api/creator-vault", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.vault) {
          setClearedUsd(data.vault.clearedBalanceUsd || 0);
          setPendingUsd(data.vault.pendingHoldingUsd || 0);
          setThresholdUsd(data.vault.thresholdUsd || 50);
          setEarnedSparks(data.wallet?.earnedSparks || 0);
          setTotalEarnedSparks(data.wallet?.totalEarnedSparks || 0);
          setRecentEarnings(data.recentEarnings || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const progressPct = Math.min(100, Math.round((clearedUsd / thresholdUsd) * 100));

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

            <Link
              href="/my-stories"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-4 py-3 text-xs font-black text-white hover:bg-slate-800 transition-all shrink-0 self-start"
            >
              <ArrowLeft className="h-4 w-4" /> Return to My Stories
            </Link>
          </div>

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
                Available for PayPal withdrawal once minimum ${thresholdUsd} threshold is met.
              </p>
            </div>

            <div className="rounded-2xl border border-amber-500/30 bg-slate-900/80 p-6 space-y-2 shadow-xl">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
                7–14 Day Holding Buffer
              </span>
              <div className="text-3xl font-black text-white">
                {loading ? "..." : `$${pendingUsd.toFixed(2)} USD`}
              </div>
              <p className="text-xs text-slate-400">
                Recent reader tips &amp; Fast Pass revenue clearing anti-fraud verification.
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
                Active cashable Sparks pool: {earnedSparks.toLocaleString()} ⚡ (82% creator split).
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
                <span className="text-slate-300">Cleared Progress: ${clearedUsd.toFixed(2)} / ${thresholdUsd.toFixed(2)}</span>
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
                <span className="text-slate-400">Gateway</span>
                <strong className="text-indigo-300">PayPal Payouts Connected</strong>
              </div>
            </div>
          </div>

          {/* Recent Creator Support & Fast Pass Earnings */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">Recent Creator Earnings Activity</h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Live Ledger
              </span>
            </div>

            {recentEarnings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-white/5 rounded-xl bg-slate-950/50">
                No Sparks tips or Fast Pass unlocks recorded yet. Publish Original Fiction or share your profile on Support Creator to start earning!
              </div>
            ) : (
              <div className="divide-y divide-white/5 text-xs">
                {recentEarnings.map((e) => (
                  <div key={e.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <strong className="text-white block">{e.note || e.type}</strong>
                      <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
                        <Clock className="h-3 w-3" /> {new Date(e.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-right font-mono">
                      <span className="block text-amber-400 font-bold">+{e.amountSparks} ⚡</span>
                      <span className="block text-emerald-400 text-[11px]">+${e.creatorUsd.toFixed(2)} USD (82%)</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </WriterAuthGate>
  );
}
