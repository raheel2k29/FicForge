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
  sessionTier: "READER" | "SUPPORTER" | "PLUS" | "ELITE";
  name: string;
  badge: string;
  priceUsd: number;
  monthlyBaseSparks: number;
  monthlyBonusSparks: number;
  totalMonthlySparks: number;
  chapterPasses: number;
  promoCredits: number;
  tagline: string;
  featured?: boolean;
  perks: string[];
}

/**
 * Active standalone Sparks storefront packages (FF-CP-01 §5).
 * Starter ($0.99) has been retired from retail sale.
 */
export const SPARKS_PACKAGES: SparksPackage[] = [
  {
    id: "casual_1000",
    name: "Casual Pack",
    badge: "Casual",
    baseSparks: 1000,
    bonusSparks: 0,
    totalSparks: 1000,
    priceUsd: 9.99,
    description: "Everyday reading & creator support.",
  },
  {
    id: "popular_5600",
    name: "Popular Value",
    badge: "Popular Value",
    baseSparks: 5000,
    bonusSparks: 600,
    totalSparks: 5600,
    priceUsd: 54.99,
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
    priceUsd: 89.99,
    description: "High-volume Sparks bundle with 1,200 bonus Sparks.",
  },
  {
    id: "patron_15600",
    name: "Patron Pack",
    badge: "Patron Pack",
    baseSparks: 13500,
    bonusSparks: 2100,
    totalSparks: 15600,
    priceUsd: 149.99,
    description: "Maximum value bundle with 2,100 bonus Sparks.",
  },
];

/**
 * Retired packages preserved solely for historical transaction/order reconciliation.
 * Never exposed on the public storefront or checkout.
 */
export const RETIRED_SPARKS_PACKAGES: SparksPackage[] = [
  {
    id: "starter_100",
    name: "Starter Pack (Retired)",
    badge: "Retired",
    baseSparks: 100,
    bonusSparks: 0,
    totalSparks: 100,
    priceUsd: 0.99,
    description: "Retired package.",
  },
  {
    id: "patron_17800",
    name: "Patron Pack (Legacy)",
    badge: "Legacy",
    baseSparks: 15000,
    bonusSparks: 2800,
    totalSparks: 17800,
    priceUsd: 124.99,
    description: "Legacy package.",
  },
];

/**
 * Membership plans (FF-CP-01 §3 & §3.1).
 * Spotlight allowances remain pending D009 owner decision (not auto-granted in prod).
 */
export const MEMBERSHIP_PLANS: MembershipPlan[] = [
  {
    tier: "READER",
    sessionTier: "READER",
    name: "Reader",
    badge: "Reader Tier Badge",
    priceUsd: 6.99,
    monthlyBaseSparks: 400,
    monthlyBonusSparks: 100,
    totalMonthlySparks: 500,
    chapterPasses: 0,
    promoCredits: 0,
    tagline: "Ad-free reading, enhanced Library organization, and 500 monthly Sparks.",
    perks: [
      "Ad-free browsing and reading",
      "Reader tier membership badge",
      "Standard username styling",
      "Enhanced Personal Library (folders, reading statuses & filters)",
    ],
  },
  {
    tier: "SUPPORTER",
    sessionTier: "SUPPORTER",
    name: "Supporter",
    badge: "Supporter Tier Badge",
    priceUsd: 10.99,
    monthlyBaseSparks: 600,
    monthlyBonusSparks: 150,
    totalMonthlySparks: 750,
    chapterPasses: 2,
    promoCredits: 0,
    tagline: "750 monthly Sparks plus 2 Chapter Passes (up to 50 Sparks each) for early access.",
    perks: [
      "Ad-free browsing and reading",
      "Supporter tier membership badge",
      "Standard username styling",
      "Enhanced Personal Library (folders, reading statuses & filters)",
    ],
  },
  {
    tier: "FORGE_PLUS",
    sessionTier: "PLUS",
    name: "Forge Plus",
    badge: "Forge Plus Tier Badge",
    priceUsd: 16.99,
    monthlyBaseSparks: 1100,
    monthlyBonusSparks: 200,
    totalMonthlySparks: 1300,
    chapterPasses: 5,
    promoCredits: 2,
    tagline: "1,300 monthly Sparks, 5 Chapter Passes, 2 Spotlight Credits, and advanced Creator Studio tools.",
    featured: true,
    perks: [
      "Ad-free browsing and reading",
      "Forge Plus tier membership badge",
      "Standard username styling",
      "Enhanced Personal Library (folders, reading statuses & filters)",
      "2 monthly Spotlight Credits (1 day featured boost)",
      "Advanced manuscript bulk importing",
      "Automated chapter release scheduling",
      "Advanced story performance analytics",
      "Chapter draft revision history",
      "Downloadable story performance reports",
    ],
  },
  {
    tier: "FORGE_ELITE",
    sessionTier: "ELITE",
    name: "Forge Elite",
    badge: "Forge Elite Tier Badge",
    priceUsd: 24.99,
    monthlyBaseSparks: 1700,
    monthlyBonusSparks: 300,
    totalMonthlySparks: 2000,
    chapterPasses: 8,
    promoCredits: 5,
    tagline: "2,000 monthly Sparks, 8 Chapter Passes, 5 Spotlight Credits, and the full Forge Elite creator suite.",
    perks: [
      "Ad-free browsing and reading",
      "Forge Elite tier membership badge",
      "Standard username styling",
      "Enhanced Personal Library (folders, reading statuses & filters)",
      "5 monthly Spotlight Credits (2.5 days featured boost)",
      "Advanced manuscript bulk importing",
      "Automated chapter release scheduling",
      "Advanced story performance analytics",
      "Chapter draft revision history",
      "Downloadable story performance reports",
      "Multi-story management dashboard",
      "Mass chapter editing and scheduling",
      "Advanced audience and reader retention analytics",
      "Advanced manuscript backup and recovery",
    ],
  },
];

export const CREATOR_SPLIT_RATIO = 0.82; // 82% Creator Vault / 18% Platform Fee
export const PLATFORM_FEE_RATIO = 0.18;
export const SPARK_USD_RATE = 0.01; // 100 Sparks = $1.00 gross face value
export const MIN_PAYOUT_THRESHOLD_USD = 50.0;
export const MIN_PAYOUT_THRESHOLD_SPARKS = 5000;
export const MIN_FAST_PASS_SPARKS = 25;
export const CHAPTER_PRICE_STEP_SPARKS = 5;
export const CHAPTER_PRICE_PRESETS = [25, 30, 50, 75, 100, 150, 200] as const;

export function isValidChapterPrice(price: number): boolean {
  return (
    Number.isInteger(price) &&
    price >= MIN_FAST_PASS_SPARKS &&
    price % CHAPTER_PRICE_STEP_SPARKS === 0
  );
}

export function getSparksPackageById(id: string): SparksPackage | undefined {
  return SPARKS_PACKAGES.find((p) => p.id === id);
}

export function getAnySparksPackageById(id: string): SparksPackage | undefined {
  return [...SPARKS_PACKAGES, ...RETIRED_SPARKS_PACKAGES].find((p) => p.id === id);
}

export function getMembershipPlanByTier(tier: string): MembershipPlan | undefined {
  return MEMBERSHIP_PLANS.find((p) => p.tier === tier);
}

export function mapDbTierToSessionTier(tier?: string | null): "FREE" | "READER" | "SUPPORTER" | "PLUS" | "ELITE" {
  switch (tier) {
    case "READER":
      return "READER";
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
