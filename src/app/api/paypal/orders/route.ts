import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";
import { getSparksPackageById } from "@/lib/commerce";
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
    const pkg = getSparksPackageById(packageId);

    if (!pkg) {
      return NextResponse.json(
        { success: false, message: "Invalid Sparks package selected." },
        { status: 400 }
      );
    }

    const customId = `${dbUser.id}|${pkg.id}`;
    const order = await createPayPalOrder({
      amountUsd: pkg.priceUsd,
      description: `FicForge ${pkg.name} (${pkg.totalSparks.toLocaleString()} Sparks)`,
      customId,
      referenceId: `${pkg.id}-${Date.now()}`,
    });

    return NextResponse.json({
      success: true,
      orderId: order.id,
      status: order.status,
      package: pkg,
    });
  } catch (error: any) {
    console.error("PayPal create order error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to initiate PayPal checkout." },
      { status: 500 }
    );
  }
}
