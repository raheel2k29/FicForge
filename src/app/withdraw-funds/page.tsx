"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WriterAuthGate from "@/components/WriterAuthGate";
import CreatorStudioHeader from "@/components/CreatorStudioHeader";
import { useStudioI18n } from "@/lib/studioI18n";
import {
  ArrowLeft,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  Clock,
  Mail,
  Send,
} from "lucide-react";

interface PayoutHistoryItem {
  id: string;
  amountUsd: number;
  sparksDeducted: number;
  status: string;
  paypalPayoutBatchId?: string | null;
  requestedAt: string;
  processedAt?: string | null;
}

export default function WithdrawFundsPage() {
  const { dir, t } = useStudioI18n();
  const [loading, setLoading] = useState(true);
  const [clearedUsd, setClearedUsd] = useState(0);
  const [pendingUsd, setPendingUsd] = useState(0);
  const [thresholdUsd, setThresholdUsd] = useState(50);
  const [paypalEmail, setPaypalEmail] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [payouts, setPayouts] = useState<PayoutHistoryItem[]>([]);

  const [savingEmail, setSavingEmail] = useState(false);
  const [submittingPayout, setSubmittingPayout] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadVault = async () => {
    try {
      const res = await fetch("/api/creator-vault", { cache: "no-store" });
      const data = await res.json();
      if (data.success && data.vault) {
        setClearedUsd(data.vault.clearedBalanceUsd || 0);
        setPendingUsd(data.vault.pendingHoldingUsd || 0);
        setThresholdUsd(data.vault.thresholdUsd || 50);
        setPaypalEmail(data.vault.paypalEmail || "");
        setPayouts(data.payouts || []);
      }
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVault();
  }, []);

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/creator-vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_PAYPAL_EMAIL",
          paypalEmail,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", message: data.message });
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to save PayPal email." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPayout(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/creator-vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REQUEST_PAYOUT",
          paypalEmail,
          amountUsd: withdrawAmount ? Number(withdrawAmount) : clearedUsd,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", message: data.message });
        setWithdrawAmount("");
        await loadVault();
      } else {
        setFeedback({ type: "error", message: data.message || "Withdrawal request failed." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setSubmittingPayout(false);
    }
  };

  const canWithdraw = clearedUsd >= thresholdUsd;

  return (
    <WriterAuthGate
      title="Sign In to Request Creator Withdrawals"
      description="Sign in to your FicForge creator account to review payout balances and request PayPal withdrawals."
    >
      <div dir={dir} className="min-h-screen bg-[#050B16] text-white">
        <CreatorStudioHeader currentTab="earnings" />
        <div className="max-w-[1180px] mx-auto py-10 px-4 sm:px-6 space-y-8">

          {/* Topbar */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 rounded-full px-3.5 py-1.5">
                <DollarSign className="h-3.5 w-3.5" /> {t("navEarnings")}
              </span>
              <h1 className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                {t("withdrawPageTitle")}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
                {t("withdrawPageSubtitle")}
              </p>
            </div>

            <Link
              href="/creator-earnings"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-4 py-3 text-xs font-black text-white hover:bg-slate-800 transition-all shrink-0 self-start"
            >
              <ArrowLeft className="h-4 w-4" /> Return to Creator Earnings
            </Link>
          </div>

          {feedback && (
            <div
              className={`rounded-2xl border p-4 flex items-center gap-3 text-xs font-bold ${
                feedback.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-red-500/40 bg-red-500/15 text-red-300"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {/* Balances Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-6">
              <strong className="block text-sm text-white">Cleared Balance</strong>
              <span className="block text-3xl font-black text-emerald-400 my-1.5">
                {loading ? "..." : `$${clearedUsd.toFixed(2)} USD`}
              </span>
              <p className="text-xs text-slate-400">
                Pending 7–14 day verification holding: ${pendingUsd.toFixed(2)} USD
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6">
              <strong className="block text-sm text-white">Payout Threshold</strong>
              <span className="block text-3xl font-black text-[#A78BFA] my-1.5">
                ${thresholdUsd.toFixed(2)} / 5,000 ⚡
              </span>
              <p className="text-xs text-slate-400">
                Minimum cleared balance required before requesting a payout.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6">
              <strong className="block text-sm text-white">Payout Schedule</strong>
              <span className="block text-3xl font-black text-[#F97316] my-1.5">
                1st &amp; 15th
              </span>
              <p className="text-xs text-slate-400">
                Approved creator payouts are batched via PayPal Payouts API.
              </p>
            </div>
          </div>

          {/* Payout Configuration & Request Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-4">
              <div className="flex items-center gap-2 text-indigo-300">
                <Mail className="h-4 w-4" />
                <h2 className="text-lg font-black text-white">PayPal Payout Account</h2>
              </div>
              <p className="text-xs text-slate-400">
                Enter the PayPal email address where your Creator Vault funds should be sent.
              </p>
              <form onSubmit={handleSaveEmail} className="space-y-3">
                <input
                  type="email"
                  required
                  value={paypalEmail}
                  onChange={(e) => setPaypalEmail(e.target.value)}
                  placeholder="creator@example.com"
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-xs text-white outline-none focus:border-[#6D5DFB]"
                />
                <button
                  type="submit"
                  disabled={savingEmail}
                  className="w-full h-10 rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 text-xs font-black text-white transition-all cursor-pointer disabled:opacity-50"
                >
                  {savingEmail ? "Saving..." : "Save PayPal Payout Email"}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-white">Request PayPal Withdrawal</h2>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${
                    canWithdraw
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {canWithdraw ? "ELIGIBLE NOW" : `NEED $${Math.max(0, thresholdUsd - clearedUsd).toFixed(2)} MORE`}
                </span>
              </div>

              <form onSubmit={handleRequestPayout} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Withdrawal Amount (USD) — Leave blank to withdraw full ${clearedUsd.toFixed(2)}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={thresholdUsd}
                    max={clearedUsd || thresholdUsd}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder={`Min $${thresholdUsd.toFixed(2)}`}
                    className="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3.5 text-xs text-white outline-none focus:border-[#F97316]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canWithdraw || submittingPayout}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] py-3.5 px-6 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {submittingPayout
                      ? "Submitting Payout Request..."
                      : canWithdraw
                      ? "Request PayPal Withdrawal"
                      : `Requires $${thresholdUsd.toFixed(2)} Cleared Balance`}
                  </span>
                </button>
              </form>
            </div>
          </div>

          {/* Payout History Table */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-4">
            <h3 className="text-lg font-black text-white">Payout Request History</h3>
            {payouts.length === 0 ? (
              <p className="text-xs text-slate-400">No withdrawal requests submitted yet.</p>
            ) : (
              <div className="divide-y divide-white/5 text-xs">
                {payouts.map((p) => (
                  <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <strong className="text-white block">
                        ${p.amountUsd.toFixed(2)} USD ({p.sparksDeducted.toLocaleString()} Sparks settled)
                      </strong>
                      <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                        <Clock className="h-3 w-3" /> Requested {new Date(p.requestedAt).toLocaleString()}
                        {p.paypalPayoutBatchId && ` · PayPal Batch #${p.paypalPayoutBatchId}`}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold self-start sm:self-auto ${
                        p.status === "COMPLETED"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : p.status === "FAILED"
                          ? "bg-red-500/20 text-red-300 border border-red-500/30"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {p.status}
                    </span>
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
