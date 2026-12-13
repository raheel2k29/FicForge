import { NextRequest, NextResponse, connection } from "next/server";
import { getPayPalClientId, getPayPalMode, isPayPalConfigured } from "@/lib/paypal";
import { SPARKS_PACKAGES, MEMBERSHIP_PLANS } from "@/lib/commerce";
import { resolveJurisdictionFromHeaders } from "@/lib/taxHelper";

export async function GET(req: NextRequest) {
  await connection();
  const detectedJurisdiction = resolveJurisdictionFromHeaders(req.headers);
  return NextResponse.json({
    success: true,
    configured: isPayPalConfigured(),
    mode: getPayPalMode(),
    clientId: getPayPalClientId(),
    currency: "USD",
    detectedJurisdiction,
    packages: SPARKS_PACKAGES,
    plans: MEMBERSHIP_PLANS,
  });
}
