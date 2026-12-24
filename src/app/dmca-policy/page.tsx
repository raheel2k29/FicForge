import { Metadata } from "next";
import Link from "next/link";
import { Copyright, Mail, ArrowRight, FileText } from "lucide-react";
import DmcaSubmissionForm from "@/components/DmcaSubmissionForm";

export const metadata: Metadata = {
  title: "DMCA and Copyright Policy — FicForge",
  description:
    "FicForge DMCA and Copyright Policy, designated copyright agent details, Takedown Notice form, and Counter Notice procedure.",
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
            DMCA and Copyright Policy
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 2026
            </span>
          </div>
        </header>

        {/* 1. Copyright reports */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">1. Copyright reports</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            If you own an exclusive copyright right, or are authorized to act for its owner, you can send a written notice under section 512 of the United States Copyright Act. Send the Copyright Takedown Notice form below or a notice with the same information to the designated agent. Use{" "}
            <Link href="/support" className="text-indigo-300 underline">
              Contact Support
            </Link>{" "}
            for plagiarism or impersonation reports under the Site Rules.
          </p>
        </section>

        {/* 2. Designated agent */}
        <section className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-6 sm:p-7 space-y-4">
          <h2 className="text-xl font-black text-white">2. Designated agent</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-300">
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Service provider</span>
              <strong className="text-white">FicForge</strong>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Designated agent</span>
              <strong className="text-white">FicForge DMCA Agent</strong>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Email</span>
              <a
                href="mailto:moderation@ficforge.org?subject=DMCA%20Copyright%20Notice%20-%20FicForge"
                className="text-orange-400 font-bold hover:underline"
              >
                moderation@ficforge.org
              </a>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <span className="text-[11px] font-bold uppercase text-slate-400 block">Support intake</span>
              <Link href="/support" className="text-indigo-300 font-bold hover:underline">
                Contact Support →
              </Link>
            </div>
          </div>
        </section>

        {/* 3. Notices and counter notices */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">3. Notices and counter notices</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            We review notices upon receipt and may ask for missing information. When a notice substantially meets the requirements, we act expeditiously to remove or disable access to the material and promptly take reasonable steps to notify the affected subscriber. We may also act when we otherwise become aware of infringement, as applicable.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            If your material is removed or disabled through this process and you believe this resulted from mistake or misidentification, send the agent a signed written counter notice. Use the Copyright Counter Notice form below or supply the same required information. We promptly send a copy of a compliant counter notice to the original complainant, including the contact information in it, and notify that person that we intend to restore access in 10 business days.
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            We restore access between 10 and 14 business days after receiving a compliant counter notice unless our designated agent first receives notice that the complainant filed a court action seeking an order to restrain the subscriber’s alleged infringement. A separate lawful restriction may still apply, in which case we explain it when permitted.
          </p>
        </section>

        {/* 4. Repeat infringement and misrepresentation */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-3">
          <h2 className="text-xl font-black text-white">4. Repeat infringement and misrepresentation</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            FicForge terminates accounts of repeat infringers in appropriate circumstances. We review confirmed violations, case history, counter notices, withdrawals, and resolved disputes before making a decision. We accommodate applicable standard technical measures and do not interfere with them. A person who knowingly makes a material misrepresentation in a notice or counter notice may be liable under 17 U.S.C. § 512(f).
          </p>
        </section>

        {/* Copyright Takedown Notice & Counter Notice Templates */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-orange-500/25 bg-slate-900/90 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-orange-400" />
              <h2 className="text-lg font-black text-white">Copyright Takedown Notice</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Submit the form below or send this signed notice to the designated agent (<strong className="text-white">moderation@ficforge.org</strong>). Provide a usable address for each item you want removed.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
              <li>Your full legal name and organization, if applicable</li>
              <li>Name of the owner of the exclusive right and your authority to act</li>
              <li>Mailing address</li>
              <li>Telephone number and email address</li>
              <li>Copyrighted work or representative list of works</li>
              <li>FicForge URLs and details that locate each item to be removed</li>
            </ul>
            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4 text-xs text-slate-300 space-y-2">
              <strong className="text-white block">Statements and signature:</strong>
              <p className="leading-relaxed">
                “I have a good faith belief that the use I am reporting is unauthorized by the copyright owner, its agent, or the law. The information in this notice is accurate. Under penalty of perjury, I state that I am authorized to act for the owner of the exclusive right I claim is infringed.”
              </p>
              <p className="text-slate-400">Physical or electronic signature • Date</p>
            </div>
          </section>

          <section className="rounded-2xl border border-indigo-500/25 bg-slate-900/90 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-400" />
              <h2 className="text-lg font-black text-white">Copyright Counter Notice</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Submit the Counter Notice form below or send this signed notice to the designated agent (<strong className="text-white">moderation@ficforge.org</strong>). FicForge sends a copy, including your contact details, to the original complainant if the counter notice meets the requirements.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
              <li>Your full legal name and FicForge username</li>
              <li>Mailing address</li>
              <li>Telephone number</li>
              <li>Email address for correspondence, if available</li>
              <li>Description and former FicForge URLs for the removed or disabled material</li>
            </ul>
            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4 text-xs text-slate-300 space-y-2">
              <strong className="text-white block">Statements and signature:</strong>
              <p className="leading-relaxed">
                “Under penalty of perjury, I state that I have a good faith belief that the material was removed or disabled because of mistake or misidentification. If my address is in the United States, I consent to the jurisdiction of the Federal District Court for the judicial district in which my address is located. If my address is outside the United States, I consent to the jurisdiction of any Federal District Court in a judicial district in which FicForge’s service provider may be found. I agree to accept service of process from the person who submitted the original notice or that person’s agent.”
              </p>
              <p className="text-slate-400">Physical or electronic signature • Date</p>
            </div>
          </section>
        </div>

        <DmcaSubmissionForm />

        <footer className="flex flex-wrap gap-3">
          <a
            href="mailto:moderation@ficforge.org?subject=DMCA%20Copyright%20Notice%20-%20FicForge"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all"
          >
            <Mail className="h-3.5 w-3.5" /> Email moderation@ficforge.org
          </a>
          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
