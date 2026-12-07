import { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Scale, Clock, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Moderation & Appeals Policy — FicForge",
  description:
    "How FicForge moderators and administrators enforce Community Guidelines, handle payout reviews, and process 30-day user appeals.",
};

export default function ModerationAppealsPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1040px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Safety &amp; Review
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Moderation &amp; Appeals Policy
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            Our moderators apply the Community Guidelines consistently and document every decision. Here is how reports, enforcement actions, monetization holds, and user appeals work on FicForge.
          </p>
        </header>

        {/* Routine vs Admin Authority */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white">1. Moderator Scope</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Routine moderation actions include correcting content ratings (<code className="text-indigo-300">G / T / M / E</code>), hiding reported comments, issuing policy warnings, applying time-limited commenting restrictions (<code className="text-indigo-300">24h / 3d / 7d / 30d</code>), and temporarily unpublishing content under review.
            </p>
          </section>

          <section className="rounded-3xl border border-indigo-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Scale className="h-4 w-4 text-indigo-400" />
              2. Administrator Authority
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Account suspensions are time-limited and subject to review. Permanent content deletion, permanent account bans, indefinite comment restrictions, financial actions, and legally significant copyright decisions require an authorized Super Admin or designated legal reviewer.
            </p>
          </section>
        </div>

        {/* Monetization & Payout Review */}
        <section className="rounded-3xl border border-amber-500/25 bg-amber-950/15 p-6 sm:p-8 space-y-3">
          <h2 className="text-xl font-black text-white">3. Monetization Holds &amp; Revenue-Share Policy</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Eligible creators receive <strong className="text-amber-300">82%</strong> of eligible creator earnings and FicForge retains <strong className="text-white">18%</strong>. FicForge may temporarily hold, review, or reverse creator earnings when there are credible copyright complaints, payment disputes, chargebacks, refund abuse, or policy violations.
          </p>
        </section>

        {/* Appeals Process */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-indigo-400" />
            <h2 className="text-xl font-black text-white">4. How to Appeal a Decision (30-Day Window)</h2>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            We preserve relevant evidence and provide the reason for enforcement whenever lawful and practical. Users may appeal relevant moderation actions within <strong className="text-white">30 days</strong> after notice:
          </p>
          <ul className="list-disc pl-5 space-y-2 text-sm text-slate-300">
            <li>
              <strong className="text-white">In-Account Appeals:</strong> Open <Link href="/account#notices" className="text-indigo-400 underline">/account#notices</Link> to submit a formal appeal directly on any policy notice.
            </li>
            <li>
              <strong className="text-white">What to Include:</strong> Identify the decision or story URL, explain why the action was mistaken or how the issue was corrected, and attach supporting details.
            </li>
            <li>
              <strong className="text-white">Independent Review:</strong> Where practical, a different reviewer assesses the appeal. Copyright counter-notices follow our separate DMCA procedure rather than the ordinary moderation appeal route.
            </li>
          </ul>
        </section>

        <footer className="flex flex-wrap gap-3">
          <Link href="/account#notices" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all">
            Open Account Policy Notices <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/dmca-policy" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            DMCA &amp; Counter-Notices <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/support" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
