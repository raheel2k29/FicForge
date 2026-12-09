import { Metadata } from "next";
import Link from "next/link";
import { DollarSign, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Creator Agreement — FicForge",
  description:
    "FicForge Creator Agreement governing publishing rights, monetization eligibility, 82% / 18% creator share, and $50 USD payouts.",
};

const SECTIONS = [
  {
    title: "1. Parties and enrollment",
    paragraphs: [
      "This agreement is between FicForge and the creator who accepts it. It adds to the Terms of Service for publishing and monetization. This agreement controls creator payment and publishing matters if a general provision conflicts with it, subject to rights that cannot be changed by agreement.",
    ],
  },
  {
    title: "2. Ownership and publishing rights",
    paragraphs: [
      "You keep any rights you lawfully hold in your work. You give FicForge a nonexclusive, worldwide license without royalties to host, store, copy, format, display, and distribute the work through FicForge and use excerpts, covers, and metadata in FicForge listings and promotion within the service. FicForge may authorize its providers to perform those functions for it. The license does not transfer ownership or grant exclusivity. You may publish elsewhere.",
      "Publish only work you are entitled to share, including cover art, licensed material, and work created with collaborators. Obtain any permissions required and resolve any obligations to collaborators. Classify and label your work accurately and do not claim ownership of material you do not own. You may unpublish your work. The license ends when you remove it, except for restricted backups and records kept for legal, safety, moderation, or payment needs, and the limited use needed to resolve outstanding transactions. We may remove content or restrict access under the Terms of Service, Site Rules, and copyright policy.",
    ],
  },
  {
    title: "3. Approved monetization",
    paragraphs: [
      "Monetization is available only for eligible works and verified creator accounts. Availability depends on where the creator receives payouts and where readers can make payments. We support a location only where applicable law and our payment provider permit the feature. Eligible original fiction may use Fast Pass when enabled. Fanfiction chapters must remain free, and payments may never buy specific fanfiction works, requests, rewards, or early access. General profile support is permitted only where enabled and under the Site Rules. No paid access or story-linked tipping is available for Explicit works. Platform memberships are separate from creator earnings. A membership payment itself does not give a creator a revenue share unless FicForge expressly agrees otherwise in writing.",
    ],
  },
  {
    title: "4. Creator share and transaction rules",
    paragraphs: [
      "For eligible monetized activity under this agreement, the creator receives 82% of the eligible value and FicForge retains 18%. We apply the split once. Before enabling monetization, we show the applicable conversion, the basis for eligible value, treatment of purchased, membership, and promotional Sparks, rounding, any separately disclosed tax withholding or provider costs, and when earnings move from pending to payable. These rules apply to activity under the accepted terms. Changes do not reduce rights or earnings already accrued under earlier terms.",
      "Sparks displayed in a reader wallet are separate from creator earnings. A creator earns only on eligible activity under the disclosed rules. Creator records show amounts pending, available, held, adjusted, or paid. We provide a way to ask about a balance or transaction through Contact Support.",
    ],
  },
  {
    title: "5. Verification, payouts and adjustments",
    paragraphs: [
      "To receive a creator payout, you must be at least 18, meet any higher age requirement that applies, have legal capacity to enter this agreement, and complete applicable identity, tax, country, and payout verification. Provide accurate details and use an eligible payout account. Routine earnings clear within 1 to 3 business days from the later of when you earn them and when the funds become available to FicForge, provided verification and risk checks pass. You can request a payout when your cleared balance reaches $50 USD. We show the available methods and any fees before you submit. We aim to submit approved requests to the payment provider within a few hours during operating hours. The provider handles delivery to your account. Contact Support for a payout reference or if a transfer fails or is returned.",
      "We may extend a hold or reverse affected earnings if a provider holds funds or a refund, chargeback, duplicate credit, suspected fraud, policy breach, or legal obligation requires review or adjustment. Where permitted, we tell you the reason, affected amount, and review route. We release eligible funds when the reason for the hold ends. You may challenge an adjustment through Contact Support. You are responsible for your taxes, subject to any withholding or reporting we must perform.",
    ],
  },
  {
    title: "6. Ending participation",
    paragraphs: [
      "You may stop publishing or ask to close your creator account. FicForge may end or restrict creator participation under the Terms of Service or Site Rules. We account for valid outstanding earnings and any permitted adjustments. We handle final payment, including balances below the regular minimum, under the disclosed closure rules and applicable law. Contact Support to resolve any outstanding balance.",
    ],
  },
  {
    title: "7. Acceptance and changes",
    paragraphs: [
      "By accepting this agreement, you agree to its terms for your creator account. FicForge will provide notice of material changes and request fresh acceptance when required. For questions or payment disputes, use Contact Support. You retain any remedies provided by applicable law.",
    ],
  },
];

export default function CreatorPayoutFaqPage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1040px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <DollarSign className="h-3.5 w-3.5" /> Creator Agreement
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Creator Agreement &amp; Payout Terms
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 2026
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-5">
            <p className="text-xs font-black uppercase text-emerald-400">Creator Revenue Share</p>
            <p className="text-3xl font-black text-white mt-1">82% / 18%</p>
            <p className="text-xs text-slate-300 mt-1">82% Creator / 18% FicForge</p>
          </div>
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5">
            <p className="text-xs font-black uppercase text-amber-400">Minimum Payout</p>
            <p className="text-3xl font-black text-white mt-1">$50 USD</p>
            <p className="text-xs text-slate-300 mt-1">Cleared balance required</p>
          </div>
          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5">
            <p className="text-xs font-black uppercase text-indigo-400">Routine Clearing</p>
            <p className="text-3xl font-black text-white mt-1">1–3 Days</p>
            <p className="text-xs text-slate-300 mt-1">Business days once funds settle</p>
          </div>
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
            </section>
          ))}
        </div>

        <footer className="flex flex-wrap gap-3">
          <Link
            href="/creator-earnings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all"
          >
            Open Creator Earnings <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            Contact Support <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/sparks-faq"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
          >
            Sparks FAQ <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
