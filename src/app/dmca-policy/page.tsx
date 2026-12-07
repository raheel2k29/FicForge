import { Metadata } from "next";
import Link from "next/link";
import { Copyright, Mail, ArrowRight, AlertCircle } from "lucide-react";

export const metadata: Metadata = {
  title: "DMCA & Copyright Procedure — FicForge",
  description:
    "How to submit copyright infringement notices, counter-notifications, and plagiarism reports on FicForge.",
};

export default function DmcaPolicyPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1040px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <Copyright className="h-3.5 w-3.5" /> Copyright Center
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Copyright Reporting &amp; DMCA Procedure
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            FicForge respects the intellectual property rights of creators and rightsholders and provides structured procedures for takedown notices, counter-notifications, and repeat-infringer enforcement.
          </p>
        </header>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            <strong className="text-white">Important Legal Notice:</strong> Filing false or misleading copyright complaints or counter-notifications can have legal consequences. Fanfiction being freely accessible or receiving voluntary support does not by itself establish fair use or entitlement to a safe harbor.
          </p>
        </div>

        {/* Designated Contact */}
        <section className="rounded-3xl border border-indigo-500/30 bg-indigo-950/20 p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-black text-white">Designated Copyright Contact</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Send formal copyright notices and counter-notifications to our designated copyright email or through our Support intake channel:
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="mailto:dmca@ficforge.org?subject=DMCA%20Copyright%20Notice%20-%20FicForge"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-5 py-3 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all"
            >
              <Mail className="h-4 w-4" />
              Email dmca@ficforge.org
            </a>
            <Link
              href="/support"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-5 py-3 text-xs font-bold text-slate-200 hover:text-white transition-all"
            >
              Submit via Support Form <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* Takedown Notice Requirements */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-black text-white">1. Submitting a Copyright Takedown Notice</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            To request removal of material you believe infringes your copyright, please include all of the following:
          </p>
          <ul className="list-disc pl-5 space-y-2 text-sm text-slate-300">
            <li>Identification of the copyrighted work claimed to have been infringed (or a representative list).</li>
            <li>The specific allegedly infringing FicForge URL, story title, chapter URL, or material location.</li>
            <li>Your full legal name, mailing address, telephone number, and email address.</li>
            <li>A statement that you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law.</li>
            <li>A statement, made under penalty of perjury where required, that the information in your notice is accurate and that you are the copyright owner or authorized to act on their behalf.</li>
            <li>A physical or electronic signature of the copyright owner or authorized representative.</li>
          </ul>
        </section>

        {/* Review & Restoration */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-3">
          <h2 className="text-xl font-black text-white">2. Review &amp; Counter-Notification Procedure</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            When we receive a sufficiently complete notice, we review it promptly and, where appropriate, remove or disable access to the material, notify the uploader, log the decision, and provide information on counter-notification procedures. We may also act when we become aware of infringement without a formal notice.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            Creators who believe content was removed by mistake or misidentification may submit a legally compliant counter-notification containing identification of the removed material, contact details, a good-faith mistake statement, consent to applicable jurisdiction and service of process, and a physical or electronic signature. Any restoration follows statutory timelines and is not an automatic immediate reversal.
          </p>
        </section>

        {/* Repeat Infringers */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 space-y-3">
          <h2 className="text-xl font-black text-white">3. Repeat-Infringer Policy &amp; Plagiarism</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            FicForge maintains and reasonably implements a repeat-infringer policy, including suspension of publishing/monetization and permanent account termination in appropriate circumstances. Non-DMCA plagiarism, stolen covers, or unauthorized reposting may also be reported directly via Story Report or Support.
          </p>
        </section>

        <footer className="flex flex-wrap gap-3">
          <Link href="/content-policy" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Content Policy <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/moderation-appeals" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Moderation &amp; Appeals <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/terms-of-service" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
            Terms of Service <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
