import { Metadata } from "next";
import Link from "next/link";
import { DollarSign, ShieldCheck, Calendar, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Creator Agreement & Payout FAQ — FicForge",
  description:
    "Creator ownership, Original vs Fanfiction publishing rules, 82% / 18% revenue share, $50 payout threshold, and payout schedule on FicForge.",
};

export default function CreatorPayoutFaqPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1060px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <DollarSign className="h-3.5 w-3.5" /> Creator Agreement &amp; Earnings
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Creator Agreement &amp; Payout FAQ
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            Creators retain 100% ownership of their original rights and earn an industry-leading <strong className="text-amber-300">82% creator share</strong> on eligible monetization.
          </p>
        </header>

        {/* Key Figures */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5">
            <p className="text-xs font-black uppercase text-emerald-400">Confirmed Revenue Split</p>
            <p className="text-3xl font-black text-white mt-1">82% / 18%</p>
            <p className="text-xs text-slate-300 mt-1">82% Creator Vault / 18% FicForge Platform Fee</p>
          </div>
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5">
            <p className="text-xs font-black uppercase text-amber-400">Minimum Payout</p>
            <p className="text-3xl font-black text-white mt-1">$50.00</p>
            <p className="text-xs text-slate-300 mt-1">5,000 eligible Sparks (100 Sparks = $1.00 gross)</p>
          </div>
          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5">
            <p className="text-xs font-black uppercase text-indigo-400">Payout Schedule</p>
            <p className="text-3xl font-black text-white mt-1">1st &amp; 15th</p>
            <p className="text-xs text-slate-300 mt-1">After 7–14 day clearing buffer via PayPal Payouts</p>
          </div>
        </div>

        {/* Creator Ownership */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-xl font-black text-white">1. Creator Ownership &amp; License</h2>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Creators retain <strong className="text-white">100% ownership</strong> of the original rights they hold. FicForge does not demand a copyright assignment or exclusive publishing agreement merely to host eligible works. Creators are responsible for rights clearance, accuracy of descriptions, tags, and ratings, and compliance with payment and publishing requirements.
          </p>
        </section>

        {/* Original vs Fanfiction */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-3xl border border-indigo-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white">2. Original Fiction Monetization</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Eligible original or properly licensed works may use paid advance chapters (Fast Pass, minimum 25 Sparks, with Chapter 1 always free) and other enabled creator monetization features, subject to review and applicable payment restrictions.
            </p>
          </section>

          <section className="rounded-3xl border border-purple-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white">3. Fanfiction Boundaries</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              All fanfiction chapters must remain freely accessible. Selling access, paywalling chapters, or promising exclusive fanfiction in exchange for Sparks or memberships is strictly prohibited.
            </p>
          </section>
        </div>

        {/* Payout Mechanics & Taxes */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-orange-400" />
            <h2 className="text-xl font-black text-white">4. Payout Clearing, Holds &amp; Tax Responsibility</h2>
          </div>
          <ul className="list-disc pl-5 space-y-2 text-sm text-slate-300">
            <li>
              <strong className="text-white">7–14 Day Clearing Window:</strong> Earnings shown in your dashboard may be pending while passing anti-fraud, refund, and chargeback checks before becoming withdrawable.
            </li>
            <li>
              <strong className="text-white">Verification &amp; Compliance:</strong> Creators requesting payouts may be required to complete identity, PayPal account ownership, tax, and anti-fraud checks.
            </li>
            <li>
              <strong className="text-white">Content Removal:</strong> Creators may remove their work at any time, subject to lawful recordkeeping, unresolved transactions, and active moderation/DMCA holds.
            </li>
            <li>
              <strong className="text-white">Taxes:</strong> Creators are solely responsible for reporting and paying applicable local taxes on their earnings.
            </li>
          </ul>
        </section>

        <footer className="flex flex-wrap gap-3">
          <Link href="/creator-earnings" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all">
            Open Creator Earnings <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/sparks-faq" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Sparks &amp; Membership FAQ <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/support" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
