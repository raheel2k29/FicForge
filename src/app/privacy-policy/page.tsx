import { Metadata } from "next";
import Link from "next/link";
import { Lock, ArrowRight, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy Policy — FicForge",
  description:
    "How FicForge collects, uses, stores, protects, and manages account, publishing, payment, and technical information.",
};

const SECTIONS = [
  {
    title: "1. Information We Collect",
    paragraphs: [
      "We collect information necessary to operate FicForge responsibly:",
    ],
    bullets: [
      "Account information: username, display name, email address, securely hashed password credentials, role, and profile details.",
      "Publishing information: stories, chapters, drafts, covers, tags, ratings, warnings, and author notes.",
      "Community participation: chapter comments, reactions, story bookmarks, reading history, author follows, reports, and moderation appeal records.",
      "Payments & creator payouts: PayPal order/subscription IDs, Sparks wallet balances, payout requests, and verification records. FicForge never stores full payment card numbers or plaintext passwords.",
      "Technical & security operations: IP address, browser/device characteristics, HTTP-only authentication cookies, and security/audit logs.",
    ],
  },
  {
    title: "2. How We Use Information",
    paragraphs: [
      "We use collected information to provide and secure accounts; publish and display stories; sync reader libraries and reading history; process Sparks purchases, memberships, refunds, and creator payouts; review content reports and appeals; prevent fraud, spam, and abuse; measure service performance; and meet legal obligations.",
      "Optional marketing or promotional communications are only sent with appropriate notice and user choice.",
    ],
  },
  {
    title: "3. Sharing and International Processing",
    paragraphs: [
      "FicForge does not sell your personal information. We share the minimum necessary information with contracted service providers that power the platform—including application hosting (Vercel), managed PostgreSQL database infrastructure (Neon), and payment processing (PayPal)—as well as with authorities when lawfully required.",
      "Some providers may process data internationally under applicable contractual and technical safeguards. Checkout card and payment credentials are handled directly by PayPal under its own security and privacy standards.",
    ],
  },
  {
    title: "4. Cookies and Choices",
    paragraphs: [
      "FicForge uses strictly necessary cookies (such as encrypted HTTP-only session cookies) to keep you signed in securely, remember 18+ age-gate acknowledgments, protect accounts, and support core platform features.",
      "You can manage or clear cookies through your browser settings, though disabling essential session cookies will prevent signing in or saving library progress.",
    ],
  },
  {
    title: "5. Storage, Security and Retention",
    paragraphs: [
      "We use reasonable organizational and technical measures—including password hashing, encrypted session tokens, role-based access control, and database isolation—to protect personal information. However, no online service can guarantee absolute security.",
      "Data is retained for as long as needed to operate your account, comply with financial/tax and DMCA recordkeeping obligations, resolve disputes, and prevent abuse. Moderation audit logs and completed financial ledger entries may be retained for compliance purposes even after account updates.",
    ],
  },
  {
    title: "6. Your Privacy Rights",
    paragraphs: [
      "Depending on applicable law, you may request access to, correction of, or deletion of your personal information, subject to lawful retention exceptions.",
      "You can update your display name, bio, avatar, banner, and social links directly in Edit Profile (/edit-profile), or submit privacy and data requests via Support (/support). We may ask for reasonable verification before processing a request.",
    ],
  },
  {
    title: "7. Age Eligibility and Policy Updates",
    paragraphs: [
      "FicForge is subject to the eligibility rules in our Terms of Service. We do not knowingly permit accounts that violate applicable minimum-age rules.",
      "We may update this Privacy Policy as the platform evolves and will provide appropriate notice of material changes on this page.",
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
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            How FicForge collects, uses, stores, protects, and manages information connected to your account, stories, library, payments, and support requests.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 2026
            </span>
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Stack: Vercel • Neon PostgreSQL • PayPal
            </span>
          </div>
        </header>

        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/20 p-5 flex items-start gap-3">
          <Shield className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            <strong className="text-white">Zero-Knowledge Payment &amp; Password Handling:</strong> FicForge does not store plaintext passwords or raw credit/debit card numbers. All checkout credentials are processed directly by PayPal.
          </p>
        </div>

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
              {sec.bullets && (
                <ul className="list-disc pl-5 space-y-2 text-sm text-slate-300">
                  {sec.bullets.map((b, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <footer className="rounded-2xl border border-white/10 bg-slate-900/90 p-6 space-y-4">
          <h3 className="text-lg font-black text-white">Privacy Requests &amp; Related Pages</h3>
          <div className="flex flex-wrap gap-3">
            <Link href="/terms-of-service" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              Terms of Service <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/edit-profile" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              Edit Profile Settings <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/support" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all">
              Contact Privacy / Support <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
