"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import WriterAuthGate from "@/components/WriterAuthGate";
import { syncServerSession } from "@/lib/authStore";
import {
  Sparkles,
  Wallet,
  Crown,
  BookOpen,
  ArrowRight,
  ArrowLeftRight,
  Clock,
  CheckCircle2,
  DollarSign,
  Plus,
  Loader2,
  AlertCircle,
  Unlock,
  TrendingUp,
} from "lucide-react";

interface WalletState {
  id: string;
  balanceSparks: number;
  purchasedSparks: number;
  bonusSparks: number;
  earnedSparks: number;
  halfPassUnits?: number;
  chapterPassesDisplay?: string;
  nextPassExpiryAt?: string | null;
  totalEarnedSparks: number;
  totalSpentSparks: number;
}

interface VaultState {
  id: string;
  clearedBalanceUsd: number;
  pendingHoldingUsd: number;
  paypalEmail: string;
  hasSavedPayPalEmail: boolean;
  isEligibleForPayout: boolean;
  thresholdUsd: number;
  splitRatio: number;
}

interface MembershipState {
  tier: string;
  status: string;
  currentPeriodEnd?: string | null;
}

interface UnlockedChapterItem {
  id: string;
  chapterId: string;
  chapterSlug: string;
  chapterTitle: string;
  chapterNumber: number;
  storyTitle: string;
  storySlug: string;
  storyCoverUrl: string | null;
  sparksSpent: number;
  unlockedAt: string;
}

interface WalletTxItem {
  id: string;
  amount: number;
  purchasedUsed: number;
  bonusUsed: number;
  creatorUsd: number | null;
  clearsAt: string | null;
  clearedAt: string | null;
  type: string;
  status: string;
  note: string | null;
  referenceId: string | null;
  createdAt: string;
}

function getClearingBadge(tx: WalletTxItem) {
  if (tx.amount <= 0 || (tx.type !== "TIP_AUTHOR" && tx.type !== "FAST_PASS_UNLOCK")) {
    return null;
  }
  if (tx.clearedAt) {
    return {
      cleared: true,
      label: "Cleared ✓",
    };
  }
  if (tx.clearsAt) {
    const diffMs = new Date(tx.clearsAt).getTime() - Date.now();
    if (diffMs <= 0) {
      return { cleared: true, label: "Cleared ✓" };
    }
    const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    const dateStr = new Date(tx.clearsAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    return {
      cleared: false,
      label: `Clears ${dateStr} (${daysLeft}d left)`,
    };
  }
  return { cleared: false, label: "7-Day Buffer" };
}

export default function SparksWalletPage() {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [vault, setVault] = useState<VaultState | null>(null);
  const [membership, setMembership] = useState<MembershipState | null>(null);
  const [unlockedChapters, setUnlockedChapters] = useState<UnlockedChapterItem[]>([]);
  const [transactions, setTransactions] = useState<WalletTxItem[]>([]);

  const [mainTab, setMainTab] = useState<"ledger" | "unlocked">("ledger");
  const [txFilter, setTxFilter] = useState<"ALL" | "TOPUPS" | "UNLOCKS" | "TIPS" | "EARNINGS" | "CONVERSIONS">("ALL");

  const [convertUsd, setConvertUsd] = useState("");
  const [converting, setConverting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadWalletData = async () => {
    try {
      const res = await fetch("/api/wallet", {
        cache: "no-store",
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        setWallet(data.wallet);
        setVault(data.vault || null);
        setMembership(data.membership || null);
        setUnlockedChapters(data.unlockedChapters || []);
        setTransactions(data.transactions || []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWalletData();
  }, []);

  const handleConvertVaultToSparks = async (e: React.FormEvent) => {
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
        credentials: "include",
        body: JSON.stringify({
          action: "CONVERT_TO_SPARKS",
          amountUsd: num,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFeedback({
          type: "error",
          message: data?.message || "Could not convert Vault balance.",
        });
        return;
      }

      setConvertUsd("");
      setFeedback({
        type: "success",
        message: data.message || "Successfully converted Vault USD into spendable Sparks!",
      });
      await Promise.all([loadWalletData(), syncServerSession()]);
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while converting Vault balance.",
      });
    } finally {
      setConverting(false);
    }
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (txFilter === "ALL") return true;
    if (txFilter === "TOPUPS") return tx.type === "PURCHASE" || tx.type === "MEMBERSHIP_STIPEND";
    if (txFilter === "UNLOCKS") return tx.type === "FAST_PASS_UNLOCK" && tx.amount < 0;
    if (txFilter === "TIPS") return tx.type === "TIP_AUTHOR" && tx.amount < 0;
    if (txFilter === "EARNINGS")
      return (tx.type === "TIP_AUTHOR" || tx.type === "FAST_PASS_UNLOCK") && tx.amount > 0;
    if (txFilter === "CONVERSIONS") return tx.type === "VAULT_TO_WALLET";
    return true;
  });

  const activeTier =
    membership && membership.status === "ACTIVE" ? membership.tier.replace("_", " ") : "FREE";
  const previewSparks = Math.max(0, Math.round((Number(convertUsd) || 0) * 100));

  return (
    <WriterAuthGate
      title="Sign In to Open Your Sparks Wallet"
      description="Sign in to view your spendable Sparks balance, bucket breakdown, unlocked Fast Pass chapters, and full transaction ledger."
    >
      <div className="min-h-screen bg-[#050B16] text-white py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1220px] mx-auto space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300 mb-2">
                <Wallet className="h-3.5 w-3.5" /> FicForge Financial Hub
              </span>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                My Sparks Wallet
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Track your Purchased &amp; Bonus Sparks, unlocked Fast Pass chapters, VIP stipends, and Creator Vault transfers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/account"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:text-white transition-all"
              >
                Account Hub
              </Link>
              <Link
                href="/premium#sparks-store"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#F97316] to-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg shadow-orange-950/40 hover:opacity-95 transition-all"
              >
                <Plus className="h-4 w-4" /> Top Up Sparks &amp; VIP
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

          {loading ? (
            <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-14 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
              <p className="text-sm font-bold">Reconciling your live Sparks ledger...</p>
            </div>
          ) : (
            <>
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Spendable Balance */}
                <div className="rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-950/30 via-slate-900 to-slate-950 p-6 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                      Spendable Sparks
                    </span>
                    <Sparkles className="h-4 w-4 text-amber-400" />
                  </div>
                  <p className="text-3xl font-black text-white">
                    ⚡ {(wallet?.balanceSparks ?? 0).toLocaleString()}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200">
                      {(wallet?.purchasedSparks ?? 0).toLocaleString()} Purchased
                    </span>
                    <span className="rounded-full bg-orange-500/15 border border-orange-500/30 px-2.5 py-0.5 text-[10px] font-bold text-orange-200">
                      {(wallet?.bonusSparks ?? 0).toLocaleString()} Bonus
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Bonus Sparks are automatically spent first.
                  </p>
                </div>

                {/* Lifetime Spent & Unlocks */}
                <div className="rounded-3xl border border-white/10 bg-slate-900/85 p-6 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                      Lifetime Spent
                    </span>
                    <Unlock className="h-4 w-4 text-indigo-400" />
                  </div>
                  <p className="text-3xl font-black text-white">
                    {(wallet?.totalSpentSparks ?? 0).toLocaleString()} ⚡
                  </p>
                  <p className="text-xs text-indigo-300 font-bold">
                    {unlockedChapters.length} Fast Pass {unlockedChapters.length === 1 ? "chapter" : "chapters"} unlocked
                  </p>
                  <button
                    type="button"
                    onClick={() => setMainTab("unlocked")}
                    className="text-[11px] font-bold text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    View Unlocked Library <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {/* Active VIP Membership & Chapter Passes */}
                <div className="rounded-3xl border border-white/10 bg-slate-900/85 p-6 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                      VIP &amp; Chapter Passes
                    </span>
                    <Crown className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-2xl font-black text-white uppercase">{activeTier}</p>
                    <span className="rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 text-[11px] font-black text-indigo-300">
                      {wallet?.chapterPassesDisplay || "0 Passes"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    1 Pass = 50 Sparks max (½ Pass = 25 Sparks).
                    {wallet?.nextPassExpiryAt
                      ? ` Next batch expires ${new Date(wallet.nextPassExpiryAt).toLocaleDateString()}.`
                      : " Passes expire 30 days after grant."}
                  </p>
                  <Link
                    href="/premium"
                    className="text-[11px] font-bold text-amber-300 hover:text-white inline-flex items-center gap-1"
                  >
                    {membership?.status === "ACTIVE" ? "Manage Plan" : "Explore VIP Plans"}{" "}
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {/* Creator Vault Isolation Card */}
                <div className="rounded-3xl border border-emerald-500/30 bg-slate-900/85 p-6 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                      Creator Vault (82%)
                    </span>
                    <DollarSign className="h-4 w-4 text-emerald-400" />
                  </div>
                  <p className="text-3xl font-black text-white">
                    ${(vault?.clearedBalanceUsd ?? 0).toFixed(2)}
                  </p>
                  <p className="text-xs text-amber-300 font-mono">
                    +${(vault?.pendingHoldingUsd ?? 0).toFixed(2)} in 7-day buffer
                  </p>
                  <Link
                    href="/creator-earnings"
                    className="text-[11px] font-bold text-emerald-300 hover:text-white inline-flex items-center gap-1"
                  >
                    Open Vault &amp; Payouts <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Convert Cleared Creator Vault USD -> Spendable Sparks */}
              {((vault?.clearedBalanceUsd ?? 0) > 0 || (vault?.pendingHoldingUsd ?? 0) > 0) && (
                <div className="rounded-3xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/35 via-slate-900 to-slate-900 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xl">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-300 uppercase tracking-wider">
                      <ArrowLeftRight className="h-3.5 w-3.5" /> Vault → Spendable Wallet Transfer
                    </div>
                    <h2 className="text-lg font-black text-white">
                      Use Your Cleared Creator Earnings as Spendable Sparks
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Creator Vault earnings are kept strictly isolated from your reader wallet so your cashout balance is protected. Want to unlock chapters or tip fellow authors without reaching the $50 PayPal cashout threshold? Convert cleared USD at <strong className="text-amber-300">$1.00 = 100 Sparks (0% fee)</strong>.
                    </p>
                  </div>

                  <form onSubmit={handleConvertVaultToSparks} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                    <div className="relative">
                      <span className="absolute left-3.5 top-3 text-xs font-mono font-bold text-slate-400">$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        max={vault?.clearedBalanceUsd || undefined}
                        value={convertUsd}
                        onChange={(e) => setConvertUsd(e.target.value)}
                        placeholder={`Max ${(vault?.clearedBalanceUsd ?? 0).toFixed(2)}`}
                        disabled={(vault?.clearedBalanceUsd ?? 0) < 1 || converting}
                        className="w-full sm:w-44 rounded-xl border border-white/15 bg-slate-950/80 pl-7 pr-3 py-2.5 text-xs font-mono text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={(vault?.clearedBalanceUsd ?? 0) < 1 || converting}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg disabled:opacity-50 cursor-pointer"
                    >
                      {converting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      )}
                      <span>
                        Convert {previewSparks > 0 ? `→ +${previewSparks.toLocaleString()} ⚡` : "to Sparks"}
                      </span>
                    </button>
                  </form>
                </div>
              )}

              {/* Main Wallet Tabs */}
              <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                <button
                  type="button"
                  onClick={() => setMainTab("ledger")}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    mainTab === "ledger"
                      ? "bg-[#6D5DFB] text-white shadow-md shadow-indigo-600/30"
                      : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  Transaction Ledger ({transactions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMainTab("unlocked")}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    mainTab === "unlocked"
                      ? "bg-[#6D5DFB] text-white shadow-md shadow-indigo-600/30"
                      : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  Unlocked Fast Pass Chapters ({unlockedChapters.length})
                </button>
              </div>

              {mainTab === "ledger" ? (
                <section className="rounded-3xl border border-white/10 bg-slate-900/85 p-6 sm:p-8 space-y-5 shadow-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-black text-white flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-amber-400" />
                      Sparks Activity &amp; Audit History
                    </h2>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "ALL", label: "All" },
                          { id: "TOPUPS", label: "Purchases & VIP" },
                          { id: "UNLOCKS", label: "Fast Pass Unlocks" },
                          { id: "TIPS", label: "Tips Sent" },
                          { id: "EARNINGS", label: "Creator Earnings" },
                          { id: "CONVERSIONS", label: "Vault Transfers" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setTxFilter(f.id)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                            txFilter === f.id
                              ? "bg-amber-500 text-slate-950 font-black"
                              : "bg-slate-950/70 text-slate-400 hover:text-white border border-white/10"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredTransactions.length === 0 ? (
                    <div className="rounded-2xl border border-white/5 bg-slate-950/50 py-12 px-4 text-center space-y-3">
                      <p className="text-sm font-bold text-slate-300">No transactions in this category yet.</p>
                      <p className="text-xs text-slate-500">
                        Purchase a Sparks bundle, activate a VIP plan, or unlock an early-access Original chapter to see records here.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/5">
                      {filteredTransactions.map((tx) => {
                        const isCreatorEarning =
                          tx.amount > 0 && (tx.type === "TIP_AUTHOR" || tx.type === "FAST_PASS_UNLOCK");
                        const clearing = getClearingBadge(tx);

                        return (
                          <div
                            key={tx.id}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs sm:text-sm font-bold text-white">
                                  {tx.note || tx.type.replace(/_/g, " ")}
                                </span>
                                {isCreatorEarning && (
                                  <span className="rounded-full bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                                    Creator Vault
                                  </span>
                                )}
                                {clearing && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                      clearing.cleared
                                        ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                                        : "bg-amber-500/15 border-amber-500/35 text-amber-300"
                                    }`}
                                  >
                                    {clearing.label}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {new Date(tx.createdAt).toLocaleString()}
                                </span>
                                {(tx.purchasedUsed > 0 || tx.bonusUsed > 0) && !isCreatorEarning && (
                                  <span className="text-slate-500">
                                    •{" "}
                                    {tx.purchasedUsed > 0 ? `${tx.purchasedUsed} purchased` : ""}
                                    {tx.purchasedUsed > 0 && tx.bonusUsed > 0 ? " + " : ""}
                                    {tx.bonusUsed > 0 ? `${tx.bonusUsed} bonus` : ""}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-left sm:text-right font-mono shrink-0">
                              <span
                                className={`text-sm font-black block ${
                                  isCreatorEarning
                                    ? "text-purple-300"
                                    : tx.amount >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-300"
                                }`}
                              >
                                {tx.amount >= 0 ? `+${tx.amount.toLocaleString()}` : tx.amount.toLocaleString()} ⚡
                              </span>
                              {tx.creatorUsd !== null && tx.creatorUsd !== 0 && (
                                <span className="text-[11px] text-emerald-400 block">
                                  {tx.creatorUsd > 0
                                    ? `+$${tx.creatorUsd.toFixed(2)} Vault USD (82%)`
                                    : `$${tx.creatorUsd.toFixed(2)} Vault USD`}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              ) : (
                <section className="rounded-3xl border border-white/10 bg-slate-900/85 p-6 sm:p-8 space-y-5 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-black text-white">Unlocked Fast Pass Chapters</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Every early-access chapter you unlocked with Sparks stays accessible on your account.
                      </p>
                    </div>
                    <Link
                      href="/browse"
                      className="text-xs font-bold text-indigo-300 hover:text-white inline-flex items-center gap-1"
                    >
                      Browse Stories <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {unlockedChapters.length === 0 ? (
                    <div className="rounded-2xl border border-white/5 bg-slate-950/50 py-12 px-4 text-center space-y-3">
                      <BookOpen className="h-8 w-8 text-slate-600 mx-auto" />
                      <p className="text-sm font-bold text-slate-300">No Fast Pass chapters unlocked yet.</p>
                      <p className="text-xs text-slate-500">
                        When you spend Sparks to read early-access Original Fiction chapters, they appear right here.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {unlockedChapters.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 flex items-center justify-between gap-4 hover:border-indigo-500/40 transition-all"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-[11px] font-bold text-indigo-300 truncate">
                              {item.storyTitle}
                            </p>
                            <h3 className="text-sm font-black text-white truncate">
                              Ch. {item.chapterNumber}: {item.chapterTitle}
                            </h3>
                            <p className="text-[11px] font-mono text-slate-400">
                              Unlocked for {item.sparksSpent} ⚡ •{" "}
                              {new Date(item.unlockedAt).toLocaleDateString()}
                            </p>
                          </div>

                          <Link
                            href={`/story/${encodeURIComponent(item.storySlug)}/${encodeURIComponent(item.chapterSlug)}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500/20 border border-indigo-500/40 px-3.5 py-2 text-xs font-black text-indigo-200 hover:bg-indigo-500/30 shrink-0 transition-all"
                          >
                            <span>Read</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </WriterAuthGate>
  );
}
