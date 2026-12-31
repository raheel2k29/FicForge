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
    title: "1. Who these Terms cover",
    paragraphs: [
      "FicForge Limited, a company incorporated in Jamaica, operates the website at ficforge.org and its reading, publishing, community and payment features (the “Service”). “FicForge,” “we,” “us” and “our” refer to FicForge Limited; “you” refers to the person using the Service.",
      "By affirmatively accepting these Terms when registering or when asked to accept an updated version, you enter into an agreement with FicForge. The Site Rules govern content and conduct. The Creator Agreement & Payout Terms governs additional publishing and payment matters for creators who accept it. If those creator-specific provisions conflict with these Terms, they control those matters, subject to mandatory law. The Privacy Policy explains our handling of personal information; accepting these Terms does not replace any separate consent required by law.",
    ],
  },
  {
    title: "2. Eligibility and accounts",
    paragraphs: [
      "You must be at least 13 years old and meet any higher minimum age applicable where you live. If you lack capacity to accept these Terms independently, you may use the Service only where lawful and with the required permission of a parent or legal guardian. Purchases require legal capacity and any necessary authorization. Creator monetization and payouts are subject to separate eligibility, verification and payment-provider requirements. We may restrict features or access by age or location where necessary.",
      "Provide accurate account information, keep it current and protect your credentials. Notify us promptly through Contact Support if you suspect unauthorized access. Do not impersonate another person, bypass restrictions, misrepresent your age or use another person’s account without authorization. Do not interfere with the Service, distribute malicious code, scrape content without authorization or engage in fraudulent transactions.",
    ],
  },
  {
    title: "3. Your content and permissions",
    paragraphs: [
      "You retain all rights you lawfully hold in your submissions, including stories, artwork, covers and community posts. You must have the necessary rights, permissions or other lawful basis to submit them, including material created with collaborators. Publishing fanfiction does not give you rights in the underlying work.",
      "You grant FicForge a worldwide, non-exclusive, royalty-free license to host, store, reproduce, technically format, display and distribute your submissions through the Service as necessary to operate it. For published content, this includes excerpts, covers and metadata used in search results, listings, previews and promotion within FicForge. Service providers may perform these functions on our behalf. You remain free to publish elsewhere, subject to rights you have granted to others.",
      "This license does not transfer ownership, permit unrelated commercial exploitation, authorize substantive edits without permission or authorize use of your work for AI training. Unpublished drafts are not licensed for public display or promotion unless you authorize publication.",
      "The license ends when you remove your submission, except for restricted backups, necessary legal, security, moderation or transaction records and limited use required to resolve outstanding transactions or honor lawful access rights. Copies previously shared by others outside FicForge may remain available. Personal information is handled under the Privacy Policy.",
    ],
  },
  {
    title: "4. Fanfiction and original fiction",
    paragraphs: [
      "Fanfiction chapters must remain free to read. Free publication does not itself establish permission to use copyrighted material or trademarks. Creators are responsible for ensuring that their submissions have a lawful basis. FicForge does not claim affiliation with or endorsement by the owners of third-party fictional worlds, characters or brands merely because they appear in user submissions.",
      "Paid fanfiction chapters, paid early access, Fast Pass, Chapter Passes, paid commissions and rewards linked to fanfiction are prohibited, including offers made through profiles, comments or external links. General voluntary support for fanfiction creators is not available at launch and may only be introduced after the necessary legal and payment-provider approvals.",
      "Fast Pass provides optional early access to eligible original-fiction chapters scheduled for free release. The chapter screen identifies the cost and planned free release date before confirmation. Publishing and accessing Explicit-rated works is disabled at launch; any future availability is subject to applicable law, eligibility controls and the Site Rules.",
    ],
  },
  {
    title: "5. Memberships, Sparks and payment",
    paragraphs: [
      "5.1 Memberships and renewal: Basic reading and publishing are free. A paid membership is optional and is not required to publish, monetize eligible works or request eligible payouts. Before you subscribe, we disclose the price, currency, applicable taxes and fees, billing interval, included benefits, any trial, renewal terms and cancellation method. Memberships renew monthly until canceled. By confirming a recurring purchase, you authorize the disclosed recurring charges. Cancel before the next renewal through the cancellation route identified in your account or payment confirmation. Cancellation stops future billing; benefits remain available through the paid period unless applicable law requires otherwise. Upgrades and downgrades take effect at the next billing cycle without proration at launch. A successful renewal grants the applicable benefits once; a failed renewal does not grant new benefits. We give advance notice of material changes to prices or benefits and obtain any further consent required by law. Downgrading or canceling does not by itself delete saved manuscripts, reading history or library contents, or remove lawful chapter access or accrued earnings.",
      "5.2 Sparks and Chapter Passes: Sparks are internal credits for eligible uses within FicForge. Purchased, membership and bonus Sparks do not expire, subject to valid transaction reversals and applicable law. Readers cannot gift, transfer, resell or redeem Sparks for cash, or use them as an investment. Eligible use may generate creator earnings under the Creator Agreement & Payout Terms. Chapter Passes are separate membership benefits for eligible original-fiction access, not wallet currency. They cannot be transferred or exchanged for cash or Sparks. The applicable redemption conditions and any permitted additional Sparks charge are shown before confirmation. Unused Chapter Passes and Spotlight credits expire at the end of the paid billing period without rollover or Sparks cashback.",
      "5.3 Spotlight: Spotlight credits included in eligible memberships may be redeemed for promotional placement where available. Standalone Spotlight purchases are not available at launch. Placement eligibility, timing, duration and any applicable remedy must be disclosed before redemption. Placement does not guarantee views, engagement or earnings.",
      "5.4 Purchases, refunds and reversals: Before confirming a purchase, review the total amount, currency, applicable taxes or fees and the products or benefits included. Payment features are available only where permitted by applicable law and supported by our payment provider. We may decline or suspend transactions for legitimate security, eligibility or compliance reasons. We do not offer discretionary refunds for correctly delivered purchases. This does not limit mandatory cancellation, withdrawal, refund or other consumer rights, including remedies for duplicate or unauthorized charges or failed delivery. Where required, we obtain separate express consent and acknowledgment before supplying digital content or services that affect a statutory withdrawal right. Contact Support for billing errors, missing credits, failed delivery or refund requests. If a payment is lawfully refunded, reversed or charged back, we may reverse the associated credits and adjust related entitlements or earnings to the extent permitted by law. Unrelated lawful balances are not forfeited merely because a transaction is disputed.",
    ],
  },
  {
    title: "6. Moderation and ending access",
    paragraphs: [
      "We may issue warnings, correct labels, restrict features or monetization, remove content, suspend accounts or terminate access in response to serious or repeated breaches, credible safety risks, fraud or legal requirements. Measures should be proportionate to the circumstances. We may act urgently while reviewing evidence and, where lawful and appropriate, explain the reason and available review process.",
      "You may appeal under the Site Rules and Moderation & Appeals Policy within 30 days after notice, or any longer period required by law. Statutory copyright counter notices follow the DMCA and Copyright Policy.",
      "You may close your account through account settings, where available, or Contact Support. Permanent termination stops future membership renewals. Closure or termination does not erase existing lawful obligations, valid balances or accrued earnings. Outstanding transactions and final creator payments are handled under the applicable purchase terms, Creator Agreement & Payout Terms and mandatory law. Required records may be retained under the Privacy Policy.",
    ],
  },
  {
    title: "7. Availability, liability and changes",
    paragraphs: [
      "We aim to provide a reliable Service, but availability may be affected by maintenance, technical failures, security incidents or third-party services. Features may be restricted or discontinued for legitimate reasons, subject to applicable notice requirements and remedies for paid services.",
      "User submissions reflect their authors’ views and are not necessarily reviewed, verified or endorsed by FicForge. We do not guarantee the accuracy, originality or lawfulness of every submission. Report suspected violations using the appropriate support or copyright process. Nothing in this provision removes FicForge’s own legal duties concerning content, safety or consumer protection.",
      "To the extent permitted by applicable law, FicForge does not warrant uninterrupted or error-free operation and is not responsible for losses caused solely by events outside its reasonable control or unauthorized acts of third parties. Nothing in these Terms excludes liability for fraud, willful misconduct, or any other liability, warranty, remedy or consumer right that cannot lawfully be excluded or limited.",
      "If any provision is unenforceable, the remaining provisions continue to apply to the extent permitted by law. We provide reasonable advance notice of material changes, or the notice required by law, and seek renewed acceptance where required. Changes do not retroactively reduce accrued rights.",
    ],
  },
  {
    title: "8. Applicable law and disputes",
    paragraphs: [
      "These Terms are governed by the laws of Jamaica, subject to mandatory protections that apply in your place of residence. This choice of law does not deprive you of any non-waivable consumer rights or access to a court, regulator or dispute resolution procedure available under applicable law.",
      "For questions, complaints or disputes, contact FicForge through Contact Support. Seeking assistance does not prevent you from exercising any statutory remedy or filing a complaint with a competent authority.",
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
              Effective Date: December 26, 2026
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
            , and{" "}
            <Link href="/moderation-appeals" className="text-indigo-300 underline">
              Moderation &amp; Appeals Policy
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
              DMCA &amp; Copyright Policy <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/moderation-appeals"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500/50 hover:text-white transition-all"
            >
              Moderation &amp; Appeals Policy <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
