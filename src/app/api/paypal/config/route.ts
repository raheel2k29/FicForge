import { NextResponse, connection } from "next/server";
import { getPayPalClientId, getPayPalMode, isPayPalConfigured } from "@/lib/paypal";
import { SPARKS_PACKAGES, MEMBERSHIP_PLANS } from "@/lib/commerce";

export async function GET() {
  await connection();
  return NextResponse.json({
    success: true,
    configured: isPayPalConfigured(),
    mode: getPayPalMode(),
    clientId: getPayPalClientId(),
    currency: "USD",
    packages: SPARKS_PACKAGES,
    plans: MEMBERSHIP_PLANS,
  });
}
