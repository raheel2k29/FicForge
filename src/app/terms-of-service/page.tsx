import { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Scale, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Terms of Service — FicForge",
  description:
    "Terms of Service governing accounts, reading, publishing, memberships, Sparks, and creator features on FicForge.",
};

const SECTIONS = [
  {
    title: "1. Agreement and Eligibility",
    paragraphs: [
      "These Terms of Service (“Terms”) govern access to FicForge (“FicForge”, “we”, “our”), including reading, publishing, user profiles, memberships, virtual Sparks, and creator features.",
      "By creating an account or using the service, you agree to these Terms as well as our Content Policy, Privacy Policy, DMCA & Copyright Policy, Moderation & Appeals Policy, and applicable Creator & Payment Terms. You must meet the minimum age applicable in your location and any additional age requirements for restricted content or payment functions. If you do not agree, do not use the service.",
    ],
  },
  {
    title: "2. Accounts and Security",
    paragraphs: [
      "Provide accurate registration details, safeguard your login credentials, and notify us promptly via Support if you suspect unauthorized access to your account.",
      "You may not impersonate others, sell or transfer accounts without authorization, evade moderation restrictions, or use automated systems to scrape or abuse the service. Username handles may only be changed once every 30 days to protect public author links and prevent impersonation. We may apply proportionate restrictions while investigating security or policy concerns.",
    ],
  },
  {
    title: "3. Writer Content and Ownership",
    paragraphs: [
      "You retain 100% of the rights you own in text, artwork, covers, and other materials you upload. Posting on FicForge does not transfer ownership of your original work to us.",
      "You grant FicForge a non-exclusive, worldwide, royalty-free license solely as needed to host, reproduce, display, format, deliver, cache, index, and promote your content in connection with operating the service, subject to your publishing settings and applicable law. This license ends when content is removed, except for reasonable backups, transaction/moderation records, prior authorized sharing, and legal obligations.",
      "You represent that you own the content or have a lawful basis to upload and share it. Fanfiction authors do not acquire ownership of third-party characters or settings merely by publishing a fan work.",
    ],
  },
  {
    title: "4. Publishing Categories & Boundaries",
    paragraphs: [
      "Fanfiction chapters must remain free to access. Writers may not charge Sparks or require memberships for access to fanfiction chapters, early fanfiction chapters, or exclusive fanfiction content.",
      "Eligible original or properly licensed fiction may offer paid early access (Fast Pass) only through features expressly enabled by FicForge. All writers must apply accurate content ratings (General, Teen, Mature, or Explicit 18+), relevant warnings, and tags, and comply with our Content Policy.",
    ],
  },
  {
    title: "5. Sparks, Memberships and Purchases",
    paragraphs: [
      "Sparks are limited-use digital platform units for supported features; they are not bank deposits, investments, securities, or transferable cash. Consumer purchase prices, bonus Sparks, and applicable checkout terms are displayed clearly at checkout before you pay.",
      "Platform memberships (Reader, Supporter, Forge Plus, and Forge Elite) renew according to the term and price disclosed at checkout until canceled. Cancellation stops future renewal charges but does not ordinarily reverse an already completed charge except where required by law or our published refund terms. Creator earnings are distinct from consumer Sparks balances and are governed by the Creator Payout & Agreement terms (82% Creator / 18% Platform share on eligible monetization).",
    ],
  },
  {
    title: "6. Conduct and Enforcement",
    paragraphs: [
      "Users must not post unlawful or infringing material, plagiarize, threaten, dox, stalk, commit fraud, share malicious software, or interfere with the service.",
      "FicForge may label, age-gate, restrict, hide, or remove content; limit features; suspend or terminate accounts; and preserve relevant evidence when reasonably necessary. Where lawful and practical, we provide the reason for an enforcement action and an in-account appeal route.",
    ],
  },
  {
    title: "7. Service Availability and Changes",
    paragraphs: [
      "We may modify features, correct errors, or temporarily interrupt service for maintenance and security. We do not guarantee uninterrupted operation, any level of readership, visibility, or creator earnings.",
      "We will provide appropriate notice of material changes when required. Nothing in these Terms excludes rights or liabilities that cannot lawfully be excluded.",
    ],
  },
  {
    title: "8. Contact & Related Policies",
    paragraphs: [
      "Questions about these Terms, account issues, or legal inquiries may be submitted through the FicForge Support Hub.",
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
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">
            These Terms explain the rules for using FicForge, including accounts, original &amp; fanfiction publishing, memberships, Sparks, creator earnings, and platform enforcement.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Effective Date: December 2026
            </span>
            <span className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5">
              Version: v1.0
            </span>
          </div>
        </header>

        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/25 p-5 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            <strong className="text-white">Summary of Key Rules:</strong> Creators keep 100% ownership of their original work. Fanfiction chapters always remain free to read. Eligible creator earnings follow an <strong className="text-amber-300">82% Creator / 18% Platform</strong> share.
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
          <h3 className="text-lg font-black text-white">Related Policies &amp; Support</h3>
          <div className="flex flex-wrap gap-3">
            <Link href="/content-policy" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              Content Policy <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/privacy-policy" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              Privacy Policy <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/dmca-policy" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              DMCA &amp; Copyright <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/creator-payout-faq" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              Creator Agreement &amp; Payouts <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/sparks-faq" className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all">
              Sparks &amp; Membership Rules <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/support" className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg hover:opacity-95 transition-all">
              Contact Support <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
