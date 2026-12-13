import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";
import { getSparksPackageById } from "@/lib/commerce";
import { calculateCheckoutTax, resolveJurisdictionFromHeaders } from "@/lib/taxHelper";
import { createPayPalOrder, isPayPalConfigured } from "@/lib/paypal";

export async function POST(req: NextRequest) {
  try {
    if (!isPayPalConfigured()) {
      return NextResponse.json(
        { success: false, message: "PayPal API credentials are not configured." },
        { status: 503 }
      );
    }

    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, message: "Please sign in to purchase Sparks." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const packageId = String(body.packageId || "").trim();
    const detectedJurisdiction = resolveJurisdictionFromHeaders(req.headers);
    const jurisdiction = detectedJurisdiction || String(body.jurisdiction || "ROW").trim();
    const pkg = getSparksPackageById(packageId);

    if (!pkg) {
      return NextResponse.json(
        { success: false, message: "Invalid Sparks package selected." },
        { status: 400 }
      );
    }

    const tax = calculateCheckoutTax(pkg.priceUsd, jurisdiction);
    const customId = `${dbUser.id}|${pkg.id}|${tax.jurisdiction}`;
    const order = await createPayPalOrder({
      amountUsd: tax.totalUsd,
      description: `FicForge ${pkg.name} (${pkg.totalSparks.toLocaleString()} Sparks)${tax.taxAmountUsd > 0 ? ` + $${tax.taxAmountUsd.toFixed(2)} Tax` : ""}`,
      customId,
      referenceId: `${pkg.id}-${Date.now()}`,
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      status: order.status,
      package: pkg,
      tax,
    });
  } catch (error: any) {
    console.error("PayPal create order error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to initiate PayPal checkout." },
      { status: 500 }
    );
  }
}
