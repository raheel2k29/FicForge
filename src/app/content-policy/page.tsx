import { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Site Rules — FicForge",
  description:
    "FicForge Site Rules covering story classification, ratings (G, T, M, E), free fanfiction boundaries, prohibited conduct, and appeals.",
};

export default function ContentPolicyPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1040px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <BookOpen className="h-3.5 w-3.5" /> FicForge Rules
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Site Rules
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 26, 2026
            </span>
          </div>
        </header>

        {/* 1. Where these rules apply */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">1. Where these rules apply</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            These rules apply to stories, covers, profiles, comments, reviews, forums, direct interactions and all other FicForge-managed spaces. Respectful disagreement, constructive criticism and fictional treatment of difficult subjects are welcome within these rules.
          </p>
        </section>

        {/* 2. Publish and label responsibly */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-4">
          <h2 className="text-xl font-black text-white">2. Publish and label responsibly</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Classify works as original fiction or fanfiction and identify the relevant fandom. Publish only material you have a lawful right to share, including covers and contributions by collaborators. Do not plagiarize, repost without permission, scrape content without authorization or misrepresent authorship. Use accurate tags and rate the highest-intensity material in the entire work; update labels when adding chapters.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            Use relevant warnings for graphic violence, sexual content, abuse or coercion, self-harm or suicide themes, major character death and extreme horror.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
            <div className="rounded-2xl border border-emerald-500/25 bg-slate-950/60 p-4 space-y-1.5">
              <strong className="text-xs font-black uppercase text-emerald-400 block">General (G)</strong>
              <p className="text-xs text-slate-300 leading-relaxed">
                Suitable for most readers; little or no intense violence, sexual content or strong language.
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-500/25 bg-slate-950/60 p-4 space-y-1.5">
              <strong className="text-xs font-black uppercase text-indigo-400 block">Teen (T)</strong>
              <p className="text-xs text-slate-300 leading-relaxed">
                Mild violence, light romance, moderate language or teen-appropriate themes.
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-slate-950/60 p-4 space-y-1.5">
              <strong className="text-xs font-black uppercase text-amber-400 block">Mature (M)</strong>
              <p className="text-xs text-slate-300 leading-relaxed">
                Strong language, intense themes, explicit violence or non-graphic sexual situations.
              </p>
            </div>
            <div className="rounded-2xl border border-rose-500/35 bg-rose-950/20 p-4 space-y-1.5">
              <strong className="text-xs font-black uppercase text-rose-400 block">Explicit (E)</strong>
              <p className="text-xs text-slate-300 leading-relaxed">
                Graphic sexual or extreme violent material. Publishing and access remain disabled unless enabled in the relevant market with adult access controls. If enabled, works must be labeled, restricted to eligible adults and free to read; paid access, Fast Pass and story-linked tips are prohibited.
              </p>
            </div>
          </div>
        </section>

        {/* 3. Keep fanfiction free */}
        <section className="rounded-2xl border border-purple-500/25 bg-slate-900/80 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">3. Keep fanfiction free</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Fanfiction chapters must remain free. Paid locks, early access, Fast Pass, Chapter Passes, paid commissions and rewards linked to fanfiction are prohibited, including offers in profiles, notes, comments and external links. General voluntary support for fanfiction creators remains disabled pending approval. Free publication does not establish permission to use third-party intellectual property.
          </p>
        </section>

        {/* 4. Prohibited conduct and content */}
        <section className="rounded-2xl border border-orange-500/30 bg-orange-950/15 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">4. Prohibited conduct and content</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Do not harass, stalk, threaten, coordinate abuse, disclose private information without authorization, impersonate others or publish maliciously defamatory material. Fiction involving real persons must comply with these rules and must not be used to intentionally harm others.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            Do not publish unlawful exploitation, child sexual exploitation material, violent extremist recruitment, incitement to violence, malware, fraud or targeted hateful abuse. Do not use fake accounts, manipulation, spam, payment abuse or account evasion to interfere with FicForge or its users.
          </p>
        </section>

        {/* 5. Reports, decisions and appeals */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">5. Reports, decisions and appeals</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Use Contact Support or the available reporting tool. Include the relevant link, rule or concern and sufficient context. Do not repost or attach illegal material. Formal copyright notices follow the DMCA and Copyright Policy. Do not misuse reporting to harass, retaliate or knowingly mislead.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            FicForge may take no action, request information, correct ratings, warn users, restrict access or monetization, remove material, suspend accounts or terminate access. We consider severity, evidence, account history and risk, and may impose urgent restrictions pending review.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            Appeal through Moderation &amp; Appeals or Contact Support within 30 days of notice, or any longer period required by law. Include the decision reference, username, reasons and relevant evidence. Where possible, a different reviewer will assess the appeal. FicForge communicates the outcome and may confirm, modify or reverse the action. Statutory copyright counter-notices follow the separate copyright procedure.
          </p>
        </section>

        <footer className="flex flex-wrap gap-3">
          <Link
            href="/moderation-appeals"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all"
          >
            Moderation and Appeals <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/dmca-policy"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            DMCA &amp; Copyright Policy <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
