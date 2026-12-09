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
      "FicForge operates the FicForge platform and acts as its data controller. This means FicForge decides why and how we use your personal information. Use Contact Support to ask a privacy question or make a request about your information.",
    ],
  },
  {
    title: "2. What we collect and why",
    paragraphs: [
      "Account and access information includes your email, username, display name, account credentials, and any age information needed to apply eligibility rules. We use it to create and secure accounts, provide access, and send service messages.",
      "Publishing and community information includes stories, images, profile text, comments, reviews, forum posts, ratings, and reports you submit. We use it to publish what you choose to share, operate community features, enforce rules, and respond to reports or appeals. Reading information may include your library, follows, and progress where you use these features. We use it to save your activity and provide the features you request.",
      "Device and security information may include IP address, browser and device type, session records, and activity logs. We use it to keep the service running, diagnose errors, and detect abuse. Where enabled, analytics may measure feature use and site performance.",
      "Support and copyright records include your contact details, case information, and any evidence you provide. We use them to respond, investigate, preserve necessary records, and fulfill legal obligations. Please share only information relevant to your request.",
      "When payment features are enabled, transaction information may include purchase or payout references, balances, status, amounts, currency, and disputes. Creator verification may require identity, tax, and payout information. We use these records to settle transactions, assess eligibility, prevent fraud, keep accounts, and meet legal duties. Follow the verification instructions in your account and use the secure channel specified for sensitive records.",
    ],
  },
  {
    title: "3. Grounds for using information",
    paragraphs: [
      "Where the law requires a legal basis, we use information to provide the service or take steps you request, meet legal obligations, or pursue legitimate interests such as service security, abuse prevention, and resolving disputes, subject to your rights. We rely on consent where required, including for optional cookies or marketing that require consent. You can withdraw consent without affecting earlier lawful processing. If information is necessary to provide or verify a feature, withholding it may prevent us from providing that feature.",
    ],
  },
  {
    title: "4. What others can see",
    paragraphs: [
      "Published works, public profiles, public badges, comments, and other public posts may be visible to others and indexed by search engines. People may save or share what you make public. We may disclose information to hosting, storage, email, support, security, or payment providers as needed for their work. Payment providers may also use information under their own privacy notices.",
      "We may disclose information to authorities or other parties when required by law or when permitted and necessary to protect rights and safety. Under the copyright process, we may share notices or counter notices with the other party as described in the DMCA and Copyright Policy.",
    ],
  },
  {
    title: "5. Cookies and communications",
    paragraphs: [
      "We use essential cookies or similar tools for functions such as sign-in, security, and storing preferences. Where applicable, use the cookie controls to manage optional technologies and change your choices. Browser controls may also let you block or delete cookies. Some account features may stop working if essential cookies are blocked. You can opt out of optional marketing through the message or your settings. We may still send essential account, security, and payment messages.",
    ],
  },
  {
    title: "6. Transfers, storage and security",
    paragraphs: [
      "Authorized service providers may process information in other countries. Where transfer rules apply, we use legally required safeguards. You may contact us to ask which safeguards apply or to request a copy where available. We limit access to people who need the information for their role and use safeguards appropriate to the information and risks.",
      "We keep active account information while needed to provide the service. After closure we remove or deidentify information when it is no longer needed, subject to applicable retention rules. Transaction records may be kept for accounting, taxes, and payment disputes. Security, moderation, and copyright records may be kept as needed to address abuse, legal claims, and required recordkeeping. Restricted backup copies may remain until their normal replacement cycle. We preserve relevant records while a legal hold or unresolved case applies.",
    ],
  },
  {
    title: "7. Younger users",
    paragraphs: [
      "FicForge accounts are unavailable to anyone under 13 or under the applicable minimum age in their location. Where required, we obtain or verify permission before providing account features to a younger user. If you believe a child has provided information contrary to these rules, contact us. We will investigate and restrict or remove information where required.",
    ],
  },
  {
    title: "8. Your choices and rights",
    paragraphs: [
      "You may update available profile settings and ask us to access, correct, or delete your personal information. Depending on the law that applies, you may also ask us to restrict processing, object to certain uses, request a copy in a portable format, or withdraw permission you gave. You can complain to your applicable data protection authority. We may verify identity before acting and may retain records where legally permitted or required. We respond within the applicable legal time.",
    ],
  },
  {
    title: "9. Contact and changes",
    paragraphs: [
      "Use Contact Support for privacy questions and requests. We post material changes with an updated effective date, provide further notice where required, and obtain any new consent the law requires.",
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
              Effective Date: December 2026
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
