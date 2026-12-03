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
    tagline: "For readers who want basic supporter perks and a recurring Spark stipend.",
    perks: [
      "100% Ad-Free reading experience",
      "Reader Supporter badge & profile flair",
      "Unlimited custom reading lists",
      "Basic Creator Studio (up to 3 drafts)",
      "Member-only platform update polls",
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
    tagline: "For active readers and developing authors publishing regular stories.",
    perks: [
      "100% Ad-Free reading experience",
      "Supporter badge upgrade & custom border",
      "Unlimited story drafts & scheduled releases",
      "Scene break divider formatting tools",
      "Priority customer & creator support",
      "Creator discovery & spotlight voting",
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
    tagline: "Unlocks professional creator tools, bulk chapter publishing, and reader analytics.",
    featured: true,
    perks: [
      "100% Ad-Free reading experience",
      "Forge Plus badge & animated banner",
      "Smart Bulk Chapter Importer (.docx / .txt)",
      "Readership Analytics Plugin (retention/drop-off)",
      "Custom Story Styling Plugin (decor & drop-caps)",
      "Boosted discovery in trending algorithm",
      "1 Monthly Story Spotlight Credit (Featured story slot)",
      "Beta access to all new creator plugins",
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
    tagline: "For top-tier serialized creators and elite patrons commanding the platform.",
    perks: [
      "100% Ad-Free VIP experience",
      "Prestigious Forge Elite Gold badge & frame",
      "Full Creator Plugin Ecosystem Access",
      "Advanced Auto-Splitter & Batch Publish Pro",
      "Fast Pass Monetization & Revenue Forecasts",
      "3 Monthly Story Spotlight Credits (Homepage Carousel & Spotlight)",
      "VIP 1-on-1 fast-track creator support",
    ],
  },
];

export const CREATOR_SPLIT_RATIO = 0.82; // 82% Creator Vault / 18% Platform Fee
export const PLATFORM_FEE_RATIO = 0.18;
export const SPARK_USD_RATE = 0.01; // 100 Sparks = $1.00 gross face value
export const MIN_PAYOUT_THRESHOLD_USD = 50.0;
export const MIN_PAYOUT_THRESHOLD_SPARKS = 5000;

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
