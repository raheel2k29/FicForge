"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getCurrentUser, syncServerSession, UserSession } from "@/lib/authStore";
import { MEMBERSHIP_PLANS, SPARKS_PACKAGES, MembershipPlan, SparksPackage } from "@/lib/commerce";
import { CHECKOUT_JURISDICTIONS, calculateCheckoutTax } from "@/lib/taxHelper";
import PayPalButtonGroup from "@/components/PayPalButtonGroup";
import AuthRequiredModal from "@/components/AuthRequiredModal";
import {
  Sparkles,
  Crown,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Receipt,
  ShieldCheck,
  CreditCard,
} from "lucide-react";

interface WalletTxItem {
  id: string;
  amount: number;
  type: string;
  status: string;
  note?: string | null;
  referenceId?: string | null;
  createdAt: string;
}

interface ActiveMembership {
  id: string;
  tier: string;
  status: string;
  paypalSubscriptionId?: string | null;
  monthlySparksStipend: number;
  promoCreditsBalance: number;
  currentPeriodEnd: string;
}

export default function PremiumStoreClient() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [paypalClientId, setPaypalClientId] = useState<string>("");
  const [paypalMode, setPaypalMode] = useState<string>("sandbox");
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [purchasedSparks, setPurchasedSparks] = useState<number>(0);
  const [bonusSparks, setBonusSparks] = useState<number>(0);
  const [earnedSparks, setEarnedSparks] = useState<number>(0);
  const [membership, setMembership] = useState<ActiveMembership | null>(null);
  const [transactions, setTransactions] = useState<WalletTxItem[]>([]);
  const [checkoutJurisdiction, setCheckoutJurisdiction] = useState<string>("US-OTHER");
  const [jurisdictionLockedByGeo, setJurisdictionLockedByGeo] = useState<boolean>(false);

  const [checkoutModal, setCheckoutModal] = useState<{
    isOpen: boolean;
    mode: "order" | "subscription";
    pkg?: SparksPackage;
    plan?: MembershipPlan;
  }>({
    isOpen: false,
    mode: "order",
  });

  const [banner, setBanner] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [cancelingSub, setCancelingSub] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalKind, setAuthModalKind] = useState<"subscription" | "sparks">("subscription");

  const loadConfigAndWallet = async () => {
    try {
      const cfgRes = await fetch("/api/paypal/config", { cache: "no-store" });
      const cfgData = await cfgRes.json();
      if (cfgData.success) {
        setPaypalClientId(cfgData.clientId || "");
        setPaypalMode(cfgData.mode || "sandbox");
        if (cfgData.detectedJurisdiction) {
          setCheckoutJurisdiction(cfgData.detectedJurisdiction);
          setJurisdictionLockedByGeo(true);
        }
      }
    } catch {}

    const user = getCurrentUser();
    setCurrentUser(user);
    if (user) {
      setWalletBalance(user.sparksBalance ?? 0);
      try {
        const wRes = await fetch("/api/wallet", { cache: "no-store" });
        const wData = await wRes.json();
        if (wData.success && wData.wallet) {
          setWalletBalance(wData.wallet.balanceSparks);
          setPurchasedSparks(wData.wallet.purchasedSparks);
          setBonusSparks(wData.wallet.bonusSparks);
          setEarnedSparks(wData.wallet.earnedSparks);
          setTransactions(wData.transactions || []);
          setMembership(wData.membership || null);
        }
      } catch {}
    }
  };

  useEffect(() => {
    loadConfigAndWallet();
    const handleAuth = () => loadConfigAndWallet();
    window.addEventListener("ficforge_auth_changed", handleAuth);
    return () => window.removeEventListener("ficforge_auth_changed", handleAuth);
  }, []);

  const handleOpenPackageCheckout = (pkg: SparksPackage) => {
    if (!currentUser) {
      setAuthModalKind("sparks");
      setAuthModalOpen(true);
      return;
    }
    setCheckoutModal({
      isOpen: true,
      mode: "order",
      pkg,
    });
  };

  const handleOpenPlanCheckout = (plan: MembershipPlan) => {
    if (!currentUser) {
      setAuthModalKind("subscription");
      setAuthModalOpen(true);
      return;
    }
    setCheckoutModal({
      isOpen: true,
      mode: "subscription",
      plan,
    });
  };

  const handleCheckoutSuccess = async (result: any) => {
    setCheckoutModal((prev) => ({ ...prev, isOpen: false }));
    setBanner({
      type: "success",
      message: result?.message || "PayPal transaction completed and credited to your account!",
    });
    await syncServerSession();
    await loadConfigAndWallet();
  };

  const handleCancelSubscription = async () => {
    if (!window.confirm("Cancel your recurring monthly PayPal membership?")) return;
    setCancelingSub(true);
    try {
      const res = await fetch("/api/paypal/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      const data = await res.json();
      if (data.success) {
        setBanner({ type: "success", message: data.message });
        await syncServerSession();
        await loadConfigAndWallet();
      } else {
        setBanner({ type: "error", message: data.message || "Failed to cancel membership." });
      }
    } catch (err: any) {
      setBanner({ type: "error", message: err?.message || "Network error" });
    } finally {
      setCancelingSub(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1180px] mx-auto">

        {/* Live Wallet & Membership Telemetry Bar */}
        <div className="mb-10 rounded-2xl border border-white/10 bg-slate-900/90 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  {currentUser ? `@${currentUser.username} Wallet` : "Guest Mode"}
                </span>
                <strong className="text-xl font-black text-white">
                  {currentUser ? `${walletBalance.toLocaleString()} Sparks` : "Sign In for Wallet"}
                </strong>
                {currentUser && (
                  <span className="block text-[11px] text-slate-400 font-mono">
                    {purchasedSparks.toLocaleString()} purchased · {bonusSparks.toLocaleString()} bonus · {earnedSparks.toLocaleString()} earned
                  </span>
                )}
              </div>
            </div>

            {currentUser && membership && membership.status === "ACTIVE" && (
              <div className="px-3.5 py-2 rounded-xl border border-purple-500/40 bg-purple-500/15 flex items-center gap-3">
                <div>
                  <span className="block text-[10px] font-mono uppercase text-purple-300 font-bold">
                    ACTIVE MEMBERSHIP
                  </span>
                  <strong className="text-xs font-black text-white">
                    {membership.tier.replace("_", " ")} · Renews {new Date(membership.currentPeriodEnd).toLocaleDateString()}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={handleCancelSubscription}
                  disabled={cancelingSub}
                  className="text-[11px] font-bold text-rose-300 hover:text-white underline cursor-pointer disabled:opacity-50"
                >
                  {cancelingSub ? "Canceling..." : "Cancel"}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold border ${
                paypalMode === "live"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              PayPal {paypalMode === "live" ? "Live Production" : "Sandbox Testing Mode"}
            </span>

            {!currentUser && (
              <Link
                href="/login?redirect=/premium"
                className="rounded-xl bg-[#6D5DFB] px-4 py-2 text-xs font-black text-white hover:opacity-95 transition-all"
              >
                Sign In to Purchase →
              </Link>
            )}
          </div>
        </div>

        {/* Status Feedback Banner */}
        {banner && (
          <div
            className={`mb-8 rounded-2xl border p-4 flex items-center justify-between gap-3 text-sm font-bold animate-in fade-in ${
              banner.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-red-500/40 bg-red-500/15 text-red-300"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {banner.type === "success" ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0" />
              )}
              <span>{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Hero Section */}
        <div className="max-w-3xl mb-12">
          <span className="inline-flex items-center text-xs font-black tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 rounded-full px-3.5 py-1.5 mb-5">
            FicForge Memberships
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-tight">
            Built for Readers. Powered for Creators.
          </h1>
          <p className="mt-4 text-lg text-slate-300 leading-relaxed">
            Upgrade your FicForge experience with monthly Sparks stipends, 100% ad-free reading, Story Spotlight promo credits, Fast Pass chapter monetization, and Creator Vault payouts.
          </p>

          <div className="mt-6 flex flex-wrap gap-4">
            <a
              href="#membership-tiers"
              className="rounded-lg bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/30 hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all"
            >
              View Membership Tiers
            </a>
            <a
              href="#sparks-store"
              className="rounded-lg border border-white/20 bg-slate-900/80 px-6 py-3 text-sm font-extrabold text-white hover:border-[#F97316] hover:text-[#F97316] transition-all"
            >
              Buy Sparks Separately
            </a>
          </div>
        </div>

        {/* Creator Tools & Plugins Spotlight Banner */}
        <div className="mb-14 rounded-2xl border border-purple-500/30 bg-gradient-to-r from-purple-950/40 via-slate-900/60 to-orange-950/30 p-8 shadow-2xl">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#A78BFA]">
                ✦ Creator Advantage
              </span>
              <h3 className="mt-2 text-2xl font-black text-white">
                Looking to publish on FicForge?
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                Memberships pair seamlessly with our{" "}
                <strong className="text-white">Creator Studio Suite</strong>: the Smart Bulk Chapter Importer (.txt / .md), Staggered Chapter Release Scheduler, Fast Pass Early Access, Story Spotlight Credits, and 82% Creator Vault PayPal payouts.
              </p>
            </div>
            <a
              href="#membership-tiers"
              className="shrink-0 rounded-xl bg-white px-5 py-2.5 text-sm font-black text-slate-950 shadow-md hover:bg-slate-200 transition-all"
            >
              Explore Creator Perks ↓
            </a>
          </div>
        </div>

        {/* 4 Membership Tiers Grid */}
        <div id="membership-tiers" className="mb-20">
          <div className="mb-8">
            <span className="text-xs font-black uppercase tracking-wider text-[#F97316]">
              Choose Your Tier
            </span>
            <h2 className="mt-2 text-3xl font-black text-white">
              Platform Membership Plans
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Memberships renew monthly via secure PayPal Subscriptions. Cancel anytime with one click.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {MEMBERSHIP_PLANS.map((plan) => {
              const isCurrentPlan = membership?.status === "ACTIVE" && membership?.tier === plan.tier;
              return (
                <div
                  key={plan.tier}
                  className={`relative flex flex-col rounded-2xl p-6 shadow-xl transition-transform hover:-translate-y-1 ${
                    plan.featured
                      ? "border-2 border-[#F97316] bg-gradient-to-b from-orange-950/20 via-slate-900/90 to-slate-900 shadow-2xl shadow-orange-500/10"
                      : "border border-white/10 bg-slate-900/70"
                  }`}
                >
                  {plan.featured && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] px-3.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-md whitespace-nowrap">
                        Most Popular · Creator Pick
                      </span>
                    </div>
                  )}

                  <span
                    className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-[11px] font-black uppercase tracking-wider ${
                      plan.featured
                        ? "mt-2 border-orange-500/40 bg-orange-500/20 text-orange-200"
                        : plan.tier === "FORGE_ELITE"
                        ? "border-amber-500/40 bg-amber-500/20 text-amber-200"
                        : "border-purple-500/40 bg-purple-500/20 text-purple-200"
                    }`}
                  >
                    {plan.badge}
                  </span>

                  <h3 className="mt-3 text-2xl font-black text-white">{plan.name}</h3>
                  <div className="mt-3 text-4xl font-black text-white">
                    ${plan.priceUsd.toFixed(2)} <span className="text-xs font-bold text-slate-400">/ month</span>
                  </div>
                  <div className="mt-2.5 space-y-1">
                    <div className="text-sm font-black text-[#F97316]">
                      {plan.monthlyBaseSparks.toLocaleString()} Base Sparks / mo
                    </div>
                    <div className="text-xs font-bold text-[#A78BFA]">
                      +{plan.monthlyBonusSparks.toLocaleString()} Bonus Sparks / mo ({plan.totalMonthlySparks.toLocaleString()} Sparks)
                    </div>
                    <div className="text-xs font-bold text-emerald-300">
                      {plan.chapterPasses > 0
                        ? `+ ${plan.chapterPasses} Chapter Passes / mo (up to 50 Sparks each)`
                        : "0 Monthly Chapter Passes"}
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-400">{plan.tagline}</p>

                  <div className="my-5 h-px bg-white/10" />

                  <ul className="space-y-2.5 text-xs text-slate-300 mb-6">
                    {plan.perks.map((perk, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#F97316] font-black">
                          {perk.includes("Spotlight") || perk.includes("Bulk") || perk.includes("Fast Pass Monetization") || perk.includes("Scheduler") ? "★" : "✓"}
                        </span>
                        <span className={perk.includes("Spotlight") ? "font-bold text-orange-300" : ""}>
                          {perk}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={isCurrentPlan}
                    onClick={() => handleOpenPlanCheckout(plan)}
                    className={`mt-auto block w-full rounded-xl py-3 text-center text-xs font-black transition-all cursor-pointer disabled:cursor-default ${
                      isCurrentPlan
                        ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                        : plan.featured
                        ? "bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white shadow-lg shadow-orange-600/30 hover:opacity-95"
                        : "border border-white/10 bg-slate-800/80 text-white hover:bg-[#6D5DFB]"
                    }`}
                  >
                    {isCurrentPlan ? "✓ Active Plan" : `Subscribe to ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sparks Storefront Packages */}
        <div id="sparks-store" className="mb-16">
          <div className="mb-8">
            <span className="text-xs font-black uppercase tracking-wider text-[#F97316]">
              Sparks Storefront
            </span>
            <h2 className="mt-2 text-3xl font-black text-white">
              Buy Sparks Packages
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Sparks can be used for tipping creators on their profiles and unlocking Fast Pass chapters on eligible original webnovels.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SPARKS_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className={`flex flex-col rounded-2xl p-5 shadow-lg transition-transform hover:-translate-y-1 ${
                  pkg.featured
                    ? "border-2 border-orange-500/60 bg-gradient-to-b from-orange-950/30 to-slate-900 shadow-xl"
                    : pkg.id === "patron_15600"
                    ? "border border-purple-500/40 bg-slate-900/80"
                    : "border border-white/10 bg-slate-900/60"
                }`}
              >
                <span
                  className={`text-[11px] font-black uppercase tracking-wider ${
                    pkg.featured
                      ? "text-[#F97316]"
                      : pkg.id === "patron_15600"
                      ? "text-[#A78BFA]"
                      : "text-slate-400"
                  }`}
                >
                  {pkg.badge}
                </span>
                <h4 className="mt-2 text-xl font-black text-white">
                  {pkg.baseSparks.toLocaleString()} Sparks
                </h4>
                <div className="mt-2 text-3xl font-black text-white">
                  ${pkg.priceUsd.toFixed(2)}
                </div>
                {pkg.bonusSparks > 0 ? (
                  <div className="mt-1 mb-5 text-xs font-black text-[#A78BFA]">
                    +{pkg.bonusSparks.toLocaleString()} Bonus ({pkg.totalSparks.toLocaleString()} total)
                  </div>
                ) : (
                  <p className="mt-2 mb-5 text-xs text-slate-400">{pkg.description}</p>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenPackageCheckout(pkg)}
                  className={`mt-auto block w-full rounded-xl py-2.5 text-center text-xs font-black text-white transition-all cursor-pointer ${
                    pkg.featured
                      ? "bg-gradient-to-r from-[#F97316] to-[#EA580C] shadow-md hover:opacity-95"
                      : pkg.id === "patron_15600"
                      ? "bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] hover:opacity-95"
                      : "bg-slate-800 hover:bg-[#6D5DFB]"
                  }`}
                >
                  Buy for ${pkg.priceUsd.toFixed(2)}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-400">
            Sparks do not expire. Purchases are final (no discretionary refunds, except where required by law). Applicable consumption taxes may apply at checkout.
          </p>
        </div>

        {/* Live Wallet Transactions Ledger */}
        {currentUser && transactions.length > 0 && (
          <div className="mb-14 rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-amber-400" />
                <h3 className="text-lg font-black text-white">Recent Sparks Wallet Ledger</h3>
              </div>
              <span className="text-xs font-mono text-slate-400">PostgreSQL Verified</span>
            </div>

            <div className="divide-y divide-white/5 text-xs">
              {transactions.slice(0, 8).map((tx) => (
                <div key={tx.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-white block">
                      {tx.note || tx.type}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {tx.type} {tx.referenceId ? `· Ref #${tx.referenceId}` : ""} · {new Date(tx.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <span
                    className={`font-mono font-black text-sm ${
                      tx.amount >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount.toLocaleString()}` : tx.amount.toLocaleString()} ⚡
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Compliance Guarantee */}
        <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-8 text-center text-sm text-slate-400">
          <strong className="block text-base font-bold text-white mb-2">
            Fanfiction Protection &amp; Safe Harbor Guarantee
          </strong>
          Fanfiction chapters on FicForge are always 100% free to read and cannot be locked, sold, Fast Passed, or placed behind paid tiers. Memberships and Sparks support the platform infrastructure, host creator tools and plugins, and empower independent writers.
        </div>

      </div>

      {/* PAYPAL CHECKOUT MODAL */}
      {checkoutModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                {checkoutModal.mode === "subscription" ? (
                  <Crown className="h-5 w-5 text-purple-400" />
                ) : (
                  <Sparkles className="h-5 w-5 text-[#F97316]" />
                )}
                <h3 className="text-lg font-black text-white">
                  {checkoutModal.mode === "subscription" ? "Confirm Membership" : "Complete Sparks Purchase"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {checkoutModal.mode === "order" && checkoutModal.pkg && (() => {
              const tax = calculateCheckoutTax(checkoutModal.pkg.priceUsd, checkoutJurisdiction);
              return (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-white/10 bg-slate-900 p-4 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-slate-400 block">{checkoutModal.pkg.name}</span>
                      <strong className="text-lg font-black text-white">
                        {checkoutModal.pkg.totalSparks.toLocaleString()} Sparks
                      </strong>
                      {checkoutModal.pkg.bonusSparks > 0 && (
                        <span className="block text-[11px] text-[#A78BFA] font-bold">
                          Includes +{checkoutModal.pkg.bonusSparks.toLocaleString()} bonus Sparks
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-[#F97316]">
                        ${tax.totalUsd.toFixed(2)}
                      </span>
                      <span className="block text-[10px] font-mono text-slate-400">USD TOTAL</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-400">
                        Billing Jurisdiction (Consumption Tax)
                      </label>
                      {jurisdictionLockedByGeo && (
                        <span className="text-[10px] font-bold text-emerald-400">
                          ✓ Auto-Detected
                        </span>
                      )}
                    </div>
                    <select
                      disabled={jurisdictionLockedByGeo}
                      value={checkoutJurisdiction}
                      onChange={(e) => setCheckoutJurisdiction(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none disabled:opacity-80 disabled:cursor-not-allowed"
                    >
                      {CHECKOUT_JURISDICTIONS.map((j) => (
                        <option key={j.code} value={j.code}>
                          {j.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex justify-between text-slate-400 pt-1">
                      <span>Subtotal</span>
                      <span className="text-white font-bold">${tax.subtotalUsd.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Estimated Tax ({(tax.taxRate * 100).toFixed(2)}%)</span>
                      <span className="text-white font-bold">${tax.taxAmountUsd.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between border-t border-white/10 pt-1.5 font-black text-white">
                      <span>Total Due</span>
                      <span className="text-[#F97316]">${tax.totalUsd.toFixed(2)} USD</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {checkoutModal.mode === "subscription" && checkoutModal.plan && (() => {
              const tax = calculateCheckoutTax(checkoutModal.plan.priceUsd, checkoutJurisdiction);
              return (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-purple-500/30 bg-purple-950/20 p-4 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-purple-300 font-bold block">
                        FicForge {checkoutModal.plan.name}
                      </span>
                      <strong className="text-base font-black text-white">
                        {checkoutModal.plan.totalMonthlySparks.toLocaleString()} Sparks / month
                      </strong>
                      <span className="block text-[11px] text-slate-400">
                        {checkoutModal.plan.chapterPasses} Chapter Passes · Ad-free reading
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-white">
                        ${checkoutModal.plan.priceUsd.toFixed(2)}
                      </span>
                      <span className="block text-[10px] font-mono text-slate-400">BASE / MONTH</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-400">
                        Billing Jurisdiction (Consumption Tax Policy)
                      </label>
                      {jurisdictionLockedByGeo && (
                        <span className="text-[10px] font-bold text-emerald-400">
                          ✓ Auto-Detected
                        </span>
                      )}
                    </div>
                    <select
                      disabled={jurisdictionLockedByGeo}
                      value={checkoutJurisdiction}
                      onChange={(e) => setCheckoutJurisdiction(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none disabled:opacity-80 disabled:cursor-not-allowed"
                    >
                      {CHECKOUT_JURISDICTIONS.map((j) => (
                        <option key={j.code} value={j.code}>
                          {j.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex justify-between text-slate-400">
                      <span>Base Monthly + Est. Tax ({(tax.taxRate * 100).toFixed(2)}%)</span>
                      <span className="text-white font-bold">${tax.totalUsd.toFixed(2)} / mo</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            <PayPalButtonGroup
              clientId={paypalClientId}
              mode={checkoutModal.mode}
              packageId={checkoutModal.pkg?.id}
              tier={checkoutModal.plan?.tier}
              jurisdiction={checkoutJurisdiction}
              onSuccess={handleCheckoutSuccess}
              onError={(msg) => setBanner({ type: "error", message: msg })}
            />

            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 text-[11px] text-slate-400 leading-relaxed">
              {checkoutModal.mode === "subscription"
                ? "Billed monthly until canceled. Applicable consumption taxes may apply. No discretionary refunds for completed billing periods."
                : "One-time purchase. Sparks never expire and are non-refundable except where required by law. Applicable consumption taxes may apply."}
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 font-mono">
              <Lock className="h-3 w-3" />
              <span>Encrypted PayPal API v2 · {paypalMode.toUpperCase()} MODE</span>
            </div>
          </div>
        </div>
      )}

      {/* Sign In / Register Prompt for Logged-Out Visitors */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        actionType="general"
        title={authModalKind === "subscription" ? "Sign In to Subscribe" : "Sign In to Buy Sparks"}
        description={
          authModalKind === "subscription"
            ? "Please sign in or create an account first so your monthly membership, ad-free perks, and Sparks stipend are credited to your profile."
            : "Please sign in or create an account first so your purchased Sparks are credited to your wallet."
        }
        redirectUrl="/premium"
      />
    </div>
  );
}
