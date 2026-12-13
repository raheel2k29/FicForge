import { CREATOR_SPLIT_RATIO, SPARK_USD_RATE } from "@/lib/commerce";

export interface TaxJurisdictionOption {
  code: string;
  label: string;
  rate: number;
}

export const CHECKOUT_JURISDICTIONS: TaxJurisdictionOption[] = [
  { code: "US-OTHER", label: "United States (No State Digital Tax)", rate: 0.0 },
  { code: "US-CA", label: "United States — California (8.25%)", rate: 0.0825 },
  { code: "US-NY", label: "United States — New York (8.875%)", rate: 0.08875 },
  { code: "US-TX", label: "United States — Texas (6.25%)", rate: 0.0625 },
  { code: "US-WA", label: "United States — Washington (10.25%)", rate: 0.1025 },
  { code: "CA", label: "Canada — HST/GST (13%)", rate: 0.13 },
  { code: "GB", label: "United Kingdom — VAT (20%)", rate: 0.2 },
  { code: "EU", label: "European Union — Standard VAT (19%)", rate: 0.19 },
  { code: "AU", label: "Australia — GST (10%)", rate: 0.1 },
  { code: "ROW", label: "Rest of World / Non-Taxable Region (0%)", rate: 0.0 },
];

export interface CheckoutTaxBreakdown {
  subtotalUsd: number;
  taxRate: number;
  taxAmountUsd: number;
  totalUsd: number;
  jurisdiction: string;
}

/**
 * Server-controlled consumption tax calculation (FF-CP-01 §7.1).
 * Customers select their jurisdiction; tax rate is strictly resolved server-side.
 */
export function calculateCheckoutTax(
  basePriceUsd: number,
  jurisdictionCode?: string | null
): CheckoutTaxBreakdown {
  const code = String(jurisdictionCode || "ROW").toUpperCase();
  const matched =
    CHECKOUT_JURISDICTIONS.find((j) => j.code === code) ||
    CHECKOUT_JURISDICTIONS[CHECKOUT_JURISDICTIONS.length - 1];

  const subtotalUsd = Number(Math.max(0, basePriceUsd).toFixed(2));
  const taxAmountUsd = Number((subtotalUsd * matched.rate).toFixed(2));
  const totalUsd = Number((subtotalUsd + taxAmountUsd).toFixed(2));

  return {
    subtotalUsd,
    taxRate: matched.rate,
    taxAmountUsd,
    totalUsd,
    jurisdiction: matched.code,
  };
}

/**
 * Funding Reserve calculation for Standalone Sparks Packs (FF-CP-01 §8).
 * Every issued Spark (base + bonus) reserves $0.0082 max creator funding obligation.
 */
export function calculateSparksPackReserveUsd(totalSparks: number): number {
  return Number((Math.max(0, totalSparks) * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(2));
}

/**
 * Funding Reserve calculation for Membership Subscriptions (FF-CP-01 §8.2).
 * Base + Bonus Sparks * $0.0082 + Chapter Passes * $0.41 (50 Sparks * $0.0082).
 */
export function calculateMembershipReserveUsd(
  totalMonthlySparks: number,
  chapterPasses: number
): number {
  const sparksReserve = Math.max(0, totalMonthlySparks) * SPARK_USD_RATE * CREATOR_SPLIT_RATIO;
  const passesReserve = Math.max(0, chapterPasses) * 50 * SPARK_USD_RATE * CREATOR_SPLIT_RATIO;
  return Number((sparksReserve + passesReserve).toFixed(2));
}

const EU_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
  "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

/**
 * Resolve customer tax jurisdiction strictly from trusted Vercel/Cloudflare edge geo headers.
 * Prevents users from manually selecting a 0% tax region to evade consumption tax.
 */
export function resolveJurisdictionFromHeaders(headers: Headers): string | null {
  const country = (
    headers.get("x-vercel-ip-country") ||
    headers.get("cf-ipcountry") ||
    ""
  )
    .trim()
    .toUpperCase();

  if (!country) return null;

  if (country === "US") {
    const region = (headers.get("x-vercel-ip-country-region") || "").trim().toUpperCase();
    if (region === "CA") return "US-CA";
    if (region === "NY") return "US-NY";
    if (region === "TX") return "US-TX";
    if (region === "WA") return "US-WA";
    return "US-OTHER";
  }

  if (country === "CA") return "CA";
  if (country === "GB" || country === "UK") return "GB";
  if (country === "AU") return "AU";
  if (EU_COUNTRIES.has(country)) return "EU";
  return "ROW";
}
