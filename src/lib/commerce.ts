export interface SparksPackage {
  id: string;
  name: string;
  badge: string;
  baseSparks: number;
  bonusSparks: number;
  totalSparks: number;
  priceUsd: number;
  description: string;
  featured?: boolean;
}

export interface MembershipPlan {
  tier: "READER" | "SUPPORTER" | "FORGE_PLUS" | "FORGE_ELITE";
  sessionTier: "SUPPORTER" | "PLUS" | "ELITE";
  name: string;
  badge: string;
  priceUsd: number;
  monthlyBaseSparks: number;
  monthlyBonusSparks: number;
  totalMonthlySparks: number;
  promoCredits: number;
  tagline: string;
  featured?: boolean;
  perks: string[];
}

export const SPARKS_PACKAGES: SparksPackage[] = [
  {
    id: "starter_100",
    name: "Starter Pack",
    badge: "Starter Pack",
    baseSparks: 100,
    bonusSparks: 0,
    totalSparks: 100,
    priceUsd: 0.99,
    description: "Baseline testing & quick tip pack.",
  },
  {
    id: "casual_1000",
    name: "Casual Pack",
    badge: "Casual",
    baseSparks: 1000,
    bonusSparks: 0,
    totalSparks: 1000,
    priceUsd: 9.99,
    description: "Everyday reading & creator tips.",
  },
  {
    id: "popular_5600",
    name: "Popular Value",
    badge: "Popular Value",
    baseSparks: 5000,
    bonusSparks: 600,
    totalSparks: 5600,
    priceUsd: 49.99,
    description: "Best balance for active readers & patrons.",
    featured: true,
  },
  {
    id: "power_9200",
    name: "Power Reader",
    badge: "Power Reader",
    baseSparks: 8000,
    bonusSparks: 1200,
    totalSparks: 9200,
    priceUsd: 79.99,
    description: "High-volume Sparks bundle with 15% bonus.",
  },
  {
    id: "patron_17800",
    name: "Patron Pack",
    badge: "Patron Pack",
    baseSparks: 15000,
    bonusSparks: 2800,
    totalSparks: 17800,
    priceUsd: 124.99,
    description: "Maximum value bundle with 2,800 bonus Sparks.",
  },
];

export const MEMBERSHIP_PLANS: MembershipPlan[] = [
  {
    tier: "READER",
    sessionTier: "SUPPORTER",
    name: "Reader",
    badge: "Reader & Starter",
    priceUsd: 4.99,
    monthlyBaseSparks: 400,
    monthlyBonusSparks: 200,
    totalMonthlySparks: 600,
    promoCredits: 0,
    tagline: "For readers who want ad-free reading, a recurring Sparks stipend, and full community perks.",
    perks: [
      "100% Ad-Free reading experience",
      "600 monthly Sparks for creator tips & Fast Pass",
      "Reader Supporter tier badge on Account Hub",
      "PostgreSQL-synced Library Bookmarks & Reading History",
      "Full Chapter Reactions, Threaded Replies & GIF Comments",
    ],
  },
  {
    tier: "SUPPORTER",
    sessionTier: "SUPPORTER",
    name: "Supporter",
    badge: "Supporter & Writer",
    priceUsd: 9.99,
    monthlyBaseSparks: 800,
    monthlyBonusSparks: 200,
    totalMonthlySparks: 1000,
    promoCredits: 0,
    tagline: "For active readers and authors building serialized works in Creator Studio.",
    perks: [
      "100% Ad-Free reading experience",
      "1,000 monthly Sparks for creator support & Fast Pass",
      "Supporter tier badge on Account Hub",
      "Full Creator Studio access (/write & /my-stories)",
      "Unlimited stories, chapters & Top/Bottom Author Notes",
      "Direct drag-and-drop cover upload & Story Wizard",
    ],
  },
  {
    tier: "FORGE_PLUS",
    sessionTier: "PLUS",
    name: "Forge Plus",
    badge: "Pro Creator & Super Reader",
    priceUsd: 14.99,
    monthlyBaseSparks: 1300,
    monthlyBonusSparks: 200,
    totalMonthlySparks: 1500,
    promoCredits: 1,
    tagline: "Built for prolific writers using bulk chapter importing, scheduled drops, and Fast Pass.",
    featured: true,
    perks: [
      "100% Ad-Free reading experience",
      "1,500 monthly Sparks + Forge Plus tier badge",
      "Smart Bulk Chapter Importer (.txt / .md auto-splitter)",
      "Staggered Chapter Release Scheduler (timed drops)",
      "Live Author Metrics (total words, views, likes & chapters)",
      "Fast Pass Early Access locking on Original Fiction",
      "1 Monthly Story Spotlight Credit (/write/promote)",
      "Official Creator Earnings & Ledger tracking",
    ],
  },
  {
    tier: "FORGE_ELITE",
    sessionTier: "ELITE",
    name: "Forge Elite",
    badge: "VIP Creator & Patron",
    priceUsd: 20.99,
    monthlyBaseSparks: 1900,
    monthlyBonusSparks: 400,
    totalMonthlySparks: 2300,
    promoCredits: 3,
    tagline: "For top-tier serialized creators and elite patrons commanding homepage spotlights & payouts.",
    perks: [
      "100% Ad-Free VIP reading & creator experience",
      "2,300 monthly Sparks + Forge Elite tier badge",
      "Full Multi-File Batch Importer & Release Scheduler",
      "Fast Pass Monetization & 82% Creator Vault Earnings",
      "PayPal Payouts & 7–14 Day Holding Vault Dashboard",
      "3 Monthly Story Spotlight Credits (Homepage Hero & Carousel)",
      "Full Story, Tag, Fandom & Age-Rating Controls",
    ],
  },
];

export const CREATOR_SPLIT_RATIO = 0.82; // 82% Creator Vault / 18% Platform Fee
export const PLATFORM_FEE_RATIO = 0.18;
export const SPARK_USD_RATE = 0.01; // 100 Sparks = $1.00 gross face value
export const MIN_PAYOUT_THRESHOLD_USD = 50.0;
export const MIN_PAYOUT_THRESHOLD_SPARKS = 5000;
export const MIN_FAST_PASS_SPARKS = 25;

export function getSparksPackageById(id: string): SparksPackage | undefined {
  return SPARKS_PACKAGES.find((p) => p.id === id);
}

export function getMembershipPlanByTier(tier: string): MembershipPlan | undefined {
  return MEMBERSHIP_PLANS.find((p) => p.tier === tier);
}

export function mapDbTierToSessionTier(tier?: string | null): "FREE" | "SUPPORTER" | "PLUS" | "ELITE" {
  switch (tier) {
    case "READER":
    case "SUPPORTER":
      return "SUPPORTER";
    case "FORGE_PLUS":
      return "PLUS";
    case "FORGE_ELITE":
      return "ELITE";
    default:
      return "FREE";
  }
}
