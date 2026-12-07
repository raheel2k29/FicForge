import { Metadata } from "next";
import Link from "next/link";
import { BookOpen, AlertTriangle, ShieldAlert, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Content Policy & Community Guidelines — FicForge",
  description:
    "Creative freedom, age ratings (G, T, M, E), required warnings, fanfiction rules, and prohibited content on FicForge.",
};

export default function ContentPolicyPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1080px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <BookOpen className="h-3.5 w-3.5" /> FicForge Guidelines
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Community Guidelines &amp; Content Policy
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            FicForge welcomes original fiction, fanfiction, alternate history, romance, fantasy, science fiction, horror, satire, and other lawful storytelling—paired with honest ratings, clear warnings, and respectful conduct.
          </p>
        </header>

        {/* 3.1 Creative Freedom & Ratings */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-3">
          <h2 className="text-xl font-black text-white">1. Creative Freedom and Ratings</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Fiction may portray difficult, violent, or controversial subjects without implying real-world endorsement. FicForge favors accurate ratings, content warnings, and informed reader choice over unnecessary censorship. However, we still restrict content where needed to comply with law, protect people from harm, and meet payment-provider requirements.
          </p>
        </section>

        {/* 3.2 Required Story Metadata & Ratings Grid */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-xl font-black text-white">2. Required Story Metadata &amp; Ratings System</h2>
            <p className="text-sm text-slate-400 mt-1 leading-relaxed">
              Creators must select the accurate <strong className="text-white">Original</strong> or <strong className="text-white">Fanfiction</strong> category, choose the rating matching the strongest material in the work, and apply relevant tags and warnings (including graphic violence, sexual content, abuse, self-harm themes, and major character death). Do not mislabel stories to bypass restrictions.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-emerald-500/25 bg-slate-950/60 p-4 space-y-1.5">
              <span className="text-xs font-black uppercase text-emerald-400">General (G)</span>
              <p className="text-xs text-slate-300 leading-relaxed">
                Suitable for most readers. Little to no intense violence, sexual content, or heavy mature themes.
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-500/25 bg-slate-950/60 p-4 space-y-1.5">
              <span className="text-xs font-black uppercase text-indigo-400">Teen (T)</span>
              <p className="text-xs text-slate-300 leading-relaxed">
                May include mild violence, light romance, moderate language, or themes suited for older teen readers.
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-slate-950/60 p-4 space-y-1.5">
              <span className="text-xs font-black uppercase text-amber-400">Mature (M)</span>
              <p className="text-xs text-slate-300 leading-relaxed">
                May include heavy profanity, intense themes, stronger action violence, trauma, or non-explicit sexual themes.
              </p>
            </div>
            <div className="rounded-2xl border border-rose-500/35 bg-rose-950/20 p-4 space-y-1.5">
              <span className="text-xs font-black uppercase text-rose-400">Explicit (E • 18+)</span>
              <p className="text-xs text-slate-300 leading-relaxed">
                Adult audiences only. Must be age-gated behind our 18+ gateway and remains subject to strict payment-provider rules.
              </p>
            </div>
          </div>
        </section>

        {/* Fanfiction & Explicit Boundaries */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-3xl border border-purple-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white">3. Fanfiction Boundaries</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              All fanfiction chapters remain <strong className="text-white">100% free to access</strong>. Writers may not charge Sparks, Fast Pass locks, or memberships for fanfiction chapters, early access, or exclusive fanfiction rewards. Voluntary creator-profile support must never be framed as purchasing fanfiction.
            </p>
          </section>

          <section className="rounded-3xl border border-rose-500/25 bg-slate-900/80 p-6 space-y-3">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              4. Explicit (18+) Limits
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Explicit-rated works require accurate tagging and pass through the mandatory 18+ age-gate before chapter access. Explicit works remain subject to payment-provider compliance restrictions and platform review.
            </p>
          </section>
        </div>

        {/* 3.3 Prohibited Behavior & Material */}
        <section className="rounded-3xl border border-orange-500/30 bg-orange-950/15 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-orange-400" />
            <h2 className="text-xl font-black text-white">5. Prohibited Behavior &amp; Material</h2>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            The following are strictly prohibited and may result in content removal, monetization holds, or permanent account bans:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300">
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <strong className="text-white block mb-1">Illegal Exploitation</strong>
              Any unlawful sexual exploitation material, trafficking, or content violating child safety laws.
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <strong className="text-white block mb-1">Plagiarism &amp; Unauthorized Reposting</strong>
              Copying another author&apos;s work, scraping, stolen covers, or impersonating another creator.
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <strong className="text-white block mb-1">Doxxing, Threats &amp; Stalking</strong>
              Credible threats, targeted harassment, sharing private personal information, or real-world violence recruitment.
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <strong className="text-white block mb-1">Fraud &amp; Malware</strong>
              Payment fraud, chargeback abuse, malware, spam campaigns, or attempting to bypass moderation bans.
            </div>
          </div>
        </section>

        {/* 3.4 & 3.5 Comments, Reports & Appeals */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-3">
          <h2 className="text-xl font-black text-white">6. Comments, Reports &amp; Appeals</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Readers may discuss, critique, and disagree with stories and ideas. Personal attacks, slurs, intimidation, spam, and doxxing are not permitted. Moderators may remove comments or issue tiered commenting mutes.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            Use the report feature for genuine policy violations—not to silence a writer over a disliked pairing or genre. Affected users may appeal moderation decisions within <strong className="text-white">30 days</strong> of notice via their Account Hub (<Link href="/account#notices" className="text-indigo-400 underline">/account#notices</Link>) or Support (<Link href="/support" className="text-indigo-400 underline">/support</Link>).
          </p>
        </section>

        <footer className="flex flex-wrap gap-3">
          <Link href="/moderation-appeals" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Moderation &amp; Appeals <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/dmca-policy" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            DMCA &amp; Copyright <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/support" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all">
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
