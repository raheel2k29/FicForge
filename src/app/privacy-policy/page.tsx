import { Metadata } from "next";
import Link from "next/link";
import { Lock, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy — FicForge",
  description:
    "How FicForge collects, uses, shares, stores, and protects personal information.",
};

const SECTIONS = [
  {
    title: "1. Who handles your information",
    paragraphs: [
      "FicForge Limited, a company incorporated in Jamaica, operates ficforge.org and is responsible for determining the purposes and means of processing personal information in connection with the service. Contact us through Contact Support for privacy questions or requests.",
    ],
  },
  {
    title: "2. Information we collect and why",
    paragraphs: [
      "Account and access information includes email, username, display name, login credentials and age-related information necessary for eligibility. We use it to administer and secure accounts and send essential service communications.",
      "Publishing and community information includes stories, images, profile text, comments, reviews, forum posts, ratings and reports. We use it to provide publishing and community features, enforce rules and resolve complaints. Unpublished drafts are not public unless you authorize publication. Reading information may include library contents, follows and reading progress, used to provide requested features.",
      "Device and security information may include IP address, browser and device type, session and activity logs. We use it to operate the service, diagnose errors and detect abuse. Analytics, where enabled, may measure feature usage and performance.",
      "Support and copyright records include contact details, case information and relevant evidence. We use them to respond, investigate and meet legal obligations. Please provide only relevant information.",
      "Where payments are enabled, transaction information may include references, balances, status, amounts, currency and disputes. Creator verification may require identity, age, guardian, tax and payout information. We use these records for eligibility, settlement, fraud prevention, accounting and legal compliance. Submit sensitive records only through the designated secure verification channel; do not post them publicly.",
    ],
  },
  {
    title: "3. Grounds for processing",
    paragraphs: [
      "Where applicable, we process information to perform our agreement or take requested steps, comply with legal obligations, or pursue legitimate interests such as service security, abuse prevention and dispute resolution, subject to your rights. We rely on consent where required, including for optional cookies or marketing. Consent may be withdrawn without affecting prior lawful processing. Refusing necessary information may prevent access to the relevant feature.",
    ],
  },
  {
    title: "4. Visibility and disclosure",
    paragraphs: [
      "Public stories, profiles, badges, comments and other public submissions may be visible to others and indexed by search engines. Others may save or share public content. We may disclose necessary information to hosting, storage, email, support, security and payment providers performing their functions. Payment providers may process information under their own privacy policies.",
      "We may disclose information where legally required or where permitted and necessary to protect rights and safety. Valid copyright notices and counter-notices may be shared with the other party, including required contact details, as described in the DMCA and Copyright Policy. We limit disclosures to information necessary for the relevant purpose.",
    ],
  },
  {
    title: "5. Cookies and communications",
    paragraphs: [
      "Essential cookies or similar technologies support login, security and preferences. Where applicable, use cookie settings to manage optional technologies and withdraw consent. Browser controls may also block or delete cookies, although essential features may stop working. Optional marketing can be declined through the message or settings; essential account, security and payment messages may still be sent.",
    ],
  },
  {
    title: "6. International transfers, retention and security",
    paragraphs: [
      "Authorized providers may process information in other countries. Where transfer rules apply, we use legally required safeguards; contact Support for information or a copy where available. Access is limited to persons who need it for their functions. We use safeguards appropriate to the information and risks, but no system can guarantee absolute security.",
      "We retain active account information as necessary to provide the service. After closure, information is deleted or anonymized when no longer needed, subject to applicable retention duties. Transaction records may be retained for accounting, tax and disputes; security, moderation and copyright records for abuse prevention, claims and required records. Restricted backups may remain until routine replacement. Relevant records may be preserved for pending cases or legal holds.",
    ],
  },
  {
    title: "7. Younger users",
    paragraphs: [
      "Accounts are unavailable to children under 13 or below any higher applicable minimum age. Where legally required, parental or guardian permission must be obtained or verified before relevant features are enabled. Creator earnings and payouts are subject to additional capacity, verification and provider requirements. If you believe a child supplied information contrary to these rules, contact Support so we can investigate and restrict or delete information as appropriate.",
    ],
  },
  {
    title: "8. Your choices and rights",
    paragraphs: [
      "You may update available profile settings and request access, correction or deletion. Depending on applicable law, you may also request restriction, object to processing, obtain portable data or withdraw consent. You may complain to the competent data protection authority. We may verify identity before acting and retain information where legally permitted or required. We respond within applicable statutory deadlines.",
    ],
  },
  {
    title: "9. Contact and changes",
    paragraphs: [
      "Use Contact Support for privacy inquiries and rights requests. We publish material changes with an updated effective date, provide additional notice where required and obtain new consent when legally necessary.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1040px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <Lock className="h-3.5 w-3.5" /> FicForge Privacy
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Privacy Policy
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 26, 2026
            </span>
          </div>
        </header>

        <div className="space-y-4">
          {SECTIONS.map((sec) => (
            <section
              key={sec.title}
              className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 sm:p-7 space-y-3"
            >
              <h2 className="text-xl font-black text-white">{sec.title}</h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="text-sm text-slate-300 leading-relaxed">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        <footer className="flex flex-wrap gap-3">
          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all"
          >
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/terms-of-service"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            Terms of Service <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/edit-profile"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            Edit Profile Settings <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
