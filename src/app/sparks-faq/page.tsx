import { Metadata } from "next";
import Link from "next/link";
import { Sparkles, Crown, ShieldAlert, ArrowRight } from "lucide-react";
import { SPARKS_PACKAGES, MEMBERSHIP_PLANS } from "@/lib/commerce";

export const metadata: Metadata = {
  title: "Sparks & Membership Rules FAQ — FicForge",
  description:
    "How consumer Sparks, bonus Sparks, VIP memberships, and fanfiction monetization boundaries work on FicForge.",
};

export default function SparksFaqPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1120px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <Sparkles className="h-3.5 w-3.5" /> Sparks &amp; Memberships
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Sparks &amp; Membership Purchase Rules
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            Sparks are limited-use digital platform units for supported FicForge features, and recurring memberships unlock ad-free reading, monthly Sparks stipends, and Creator Studio tools.
          </p>
        </header>

        {/* Live Sparks Packages */}
        <section className="space-y-4">
          <h2 className="text-xl font-black text-white">1. Consumer Sparks Packages</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SPARKS_PACKAGES.map((pkg) => (
              <div
                key={pkg.id}
                className={`rounded-2xl border p-5 space-y-2 ${
                  pkg.featured
                    ? "border-orange-500/45 bg-orange-500/10"
                    : "border-white/10 bg-slate-900/80"
                }`}
              >
                <span className="inline-block rounded-full bg-indigo-500/20 border border-indigo-500/35 px-2.5 py-0.5 text-[10px] font-black uppercase text-indigo-200">
                  {pkg.badge}
                </span>
                <p className="text-sm font-black text-white">{pkg.baseSparks.toLocaleString()} Sparks</p>
                <p className="text-2xl font-black text-white">${pkg.priceUsd.toFixed(2)}</p>
                {pkg.bonusSparks > 0 && (
                  <p className="text-xs font-bold text-orange-400">
                    +{pkg.bonusSparks.toLocaleString()} bonus ({pkg.totalSparks.toLocaleString()} total)
                  </p>
                )}
                <p className="text-xs text-slate-400 leading-relaxed">{pkg.description}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Sparks are digital platform units—not bank deposits, investments, or transferable cash. Consumer Sparks cannot be redeemed directly for cash; writer payouts arise separately from eligible creator earnings.
          </p>
        </section>

        {/* Live Membership Plans */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-400" />
            <h2 className="text-xl font-black text-white">2. Recurring Platform Memberships</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {MEMBERSHIP_PLANS.map((plan) => (
              <div
                key={plan.tier}
                className={`rounded-2xl border p-5 space-y-2 ${
                  plan.featured
                    ? "border-indigo-400/50 bg-indigo-950/30"
                    : "border-white/10 bg-slate-900/80"
                }`}
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  {plan.badge}
                </span>
                <h3 className="text-lg font-black text-white">{plan.name}</h3>
                <p className="text-2xl font-black text-white">
                  ${plan.priceUsd.toFixed(2)}
                  <span className="text-xs font-normal text-slate-400"> / month</span>
                </p>
                <p className="text-xs font-bold text-indigo-300">
                  {plan.monthlyBaseSparks.toLocaleString()} Base + {plan.monthlyBonusSparks} Bonus ({plan.totalMonthlySparks.toLocaleString()} Sparks)
                </p>
                <p className="text-xs font-bold text-emerald-300">
                  {plan.chapterPasses} Chapter {plan.chapterPasses === 1 ? "Pass" : "Passes"} / mo
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">{plan.tagline}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Memberships renew monthly at the price shown at checkout until canceled. Cancellation stops future renewal charges but does not reverse completed charges except where required by law or refund terms.
          </p>
        </section>

        {/* Fanfiction & Refund Rules */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-3xl border border-purple-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white">3. Fanfiction Boundary</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Paid memberships and Sparks <strong className="text-white">never</strong> unlock paywalled fanfiction chapters. All fanfiction chapters remain 100% free to read. Sparks may be used on eligible Original Fiction Fast Pass chapters (min. 25 Sparks) or voluntary creator-profile support.
            </p>
          </section>

          <section className="rounded-3xl border border-orange-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-orange-400" />
              4. Non-Expiring Sparks &amp; No Discretionary Refunds
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sparks do not expire once credited. FicForge does not offer discretionary refunds for changes of mind on Sparks, memberships, or passes (all mandatory legal cancellation and refund rights still apply). Payment reversals or chargebacks adjust associated balances.
            </p>
          </section>
        </div>

        <footer className="flex flex-wrap gap-3">
          <Link href="/premium" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all">
            View Sparks &amp; Memberships <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/creator-payout-faq" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Creator Agreement &amp; Payouts <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/support" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
