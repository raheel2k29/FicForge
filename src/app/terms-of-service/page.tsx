import { Metadata } from "next";
import Link from "next/link";
import { Scale, ShieldCheck, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Terms of Service — FicForge",
  description:
    "Terms of Service governing access to FicForge, reading, publishing, community features, memberships, Sparks, and creator features.",
};

const SECTIONS = [
  {
    title: "1. Who these terms cover",
    paragraphs: [
      "FicForge operates the FicForge website and its reading, publishing, community, and payment features where available. In these terms, “we” means FicForge and “you” means the person using FicForge.",
      "You accept these terms when you agree to them at registration or when prompted to accept an update. Our Site Rules govern conduct and content. The Creator Agreement adds terms for creators who accept it. Our Privacy Policy explains how we handle personal information.",
    ],
  },
  {
    title: "2. Eligibility and accounts",
    paragraphs: [
      "You must be at least 13 to open an account and meet any higher age requirement where you live. If you are too young to agree to these terms on your own, you may use an account only where the law permits it and with any required permission from a parent or legal guardian. You must have the legal capacity and any required authorization to make a purchase. Additional age and verification rules apply to creator payouts. Access to some markets or features may be limited.",
      "Keep your account details accurate and your login secure. Use Contact Support to report unauthorized access. Do not impersonate others, evade account restrictions, or use someone else’s account without authorization.",
    ],
  },
  {
    title: "3. Your content and permissions",
    paragraphs: [
      "You keep the rights you lawfully hold in your stories, art, posts, and other submissions. You must have permission or another lawful basis for everything you submit, including cover art, excerpts, and material involving another owner’s intellectual property. Uploading fanfiction gives you no ownership of its source material.",
      "You give FicForge a worldwide, nonexclusive license without royalties to store, copy, format, display, and make your submission available as needed to provide the service. This includes displaying public submissions in search results, story listings, and previews on FicForge. Providers may act on our behalf for those purposes under our instructions. This license does not authorize sale of your work or unrelated use. It ends when you remove the submission, subject to restricted backups and required legal, payment, or safety records. Copies that others shared outside FicForge may remain public. We handle personal information under the Privacy Policy.",
    ],
  },
  {
    title: "4. Fanfiction and original fiction",
    paragraphs: [
      "FicForge keeps fanfiction chapters free by disabling Fast Pass and paid chapter locks. Do not sell fanfiction chapters or offer paid commissions, early access, or rewards tied to fanfiction. General profile support, where enabled, must follow the Site Rules.",
      "Fast Pass gives early access to eligible original fiction chapters scheduled to become free. The chapter screen shows the cost and planned free release before you confirm.",
    ],
  },
  {
    title: "5. Memberships, Sparks and payment",
    paragraphs: [
      "A membership is a platform subscription. Before you subscribe, we show the price, currency, billing interval, benefits, any trial and when renewal begins, and the cancellation method. Recurring memberships renew at the stated interval until canceled. The account or payment confirmation provides the cancellation route. Cancel before the renewal date to avoid the next charge. Unless otherwise stated or required by law, access continues through the paid period. We give advance notice of material changes to price or benefits as required by law.",
      "Sparks do not expire. Once credited to your account, they remain available until you spend, gift, or transfer them through an approved FicForge feature, subject to valid refunds and reversals. Readers cannot redeem Sparks for cash, sell or transfer them outside FicForge, or use them as an investment. Purchased, membership, and promotional Sparks may have different eligibility and refund rules, which we disclose before purchase or award. An approved use may generate creator earnings under the Creator Agreement.",
      "Before payment, we show the total charge, applicable taxes or fees, and the credits or benefits included. Contact Support for duplicate, unauthorized, or failed charges, missing credits, and refund requests. We apply the terms disclosed for the purchase and any legal cancellation or refund rights. We may reverse associated credits and adjust related earnings if a payment is refunded or reversed, to the extent allowed by law. A payment dispute does not remove any rights you have under applicable law.",
    ],
  },
  {
    title: "6. Moderation and ending access",
    paragraphs: [
      "We may warn users, change labels, limit features, remove content, suspend or end access for serious or repeated breaches, credible safety risks, fraud, or legal requirements. We may take urgent action while reviewing evidence. When permitted and appropriate, we explain the action and available appeal route. Use the Site Rules for appeals and the DMCA and Copyright Policy for statutory copyright responses.",
      "You may close your account through account settings where available or through Contact Support. Closing an account does not erase obligations or valid balances that arose earlier. We explain how to cancel any active membership and address outstanding transactions.",
    ],
  },
  {
    title: "7. Availability, rights and changes",
    paragraphs: [
      "We work to keep FicForge available, but features may be interrupted or withdrawn. Creators can use Spotlight credits included in eligible memberships or purchased separately when available. Redeeming a credit provides homepage placement under the eligibility, timing, and duration shown before redemption. We do not guarantee views or earnings. Nothing in these terms limits rights, remedies, or liability that the law protects. If a term cannot be enforced, the remaining terms continue where the law allows.",
      "We give reasonable notice of material changes, or the notice required by law, and seek fresh acceptance where required. We do not use an update to reduce accrued rights retroactively. Contact Support with concerns or disputes. You may also use any court, regulator, or other dispute process available under applicable law.",
    ],
  },
];

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1040px] mx-auto space-y-8">
        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-orange-400">
            <Scale className="h-3.5 w-3.5" /> FicForge Legal
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            Terms of Service
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 2026
            </span>
          </div>
        </header>

        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/25 p-5 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            These Terms apply alongside our{" "}
            <Link href="/content-policy" className="text-indigo-300 underline">
              Site Rules
            </Link>
            ,{" "}
            <Link href="/creator-payout-faq" className="text-indigo-300 underline">
              Creator Agreement
            </Link>
            ,{" "}
            <Link href="/privacy-policy" className="text-indigo-300 underline">
              Privacy Policy
            </Link>
            , and{" "}
            <Link href="/dmca-policy" className="text-indigo-300 underline">
              DMCA and Copyright Policy
            </Link>
            .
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
            </section>
          ))}
        </div>

        <footer className="rounded-2xl border border-white/10 bg-slate-900/90 p-6 space-y-4">
          <h3 className="text-lg font-black text-white">Questions or Disputes</h3>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/support"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all"
            >
              Contact Support <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/content-policy"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
            >
              Site Rules <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/creator-payout-faq"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
            >
              Creator Agreement <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/privacy-policy"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
            >
              Privacy Policy <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/dmca-policy"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
            >
              DMCA &amp; Copyright <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
