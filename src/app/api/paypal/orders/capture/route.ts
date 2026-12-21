import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { ensureSparksWallet, resolveDbUser } from "@/lib/walletHelper";
import { getSparksPackageById } from "@/lib/commerce";
import { calculateCheckoutTax, calculateSparksPackReserveUsd } from "@/lib/taxHelper";
import { capturePayPalOrder, getPayPalOrder } from "@/lib/paypal";
import { sendFicForgeEmail } from "@/lib/mailer";
import { paymentReceiptTemplate } from "@/lib/emailTemplates";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, message: "Authentication required to verify purchase." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const orderId = String(body.orderId || "").trim();
    const fallbackPackageId = String(body.packageId || "").trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, message: "Missing PayPal orderId." },
        { status: 400 }
      );
    }

    // 1. Check idempotency before calling PayPal if already recorded
    const existingTx = await prisma.sparksTransaction.findUnique({
      where: { idempotencyKey: `order_${orderId}` },
      include: { wallet: true },
    });
    if (existingTx) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        sparksBalance: existingTx.wallet.balanceSparks,
        message: "Sparks purchase was already credited to your wallet.",
      });
    }

    // 2. Capture or inspect order on PayPal
    let captureData: any;
    try {
      captureData = await capturePayPalOrder(orderId);
    } catch (capErr: any) {
      // If order was already captured, inspect its state
      const existingOrder = await getPayPalOrder(orderId).catch(() => null);
      if (existingOrder?.status === "COMPLETED") {
        captureData = existingOrder;
      } else {
        throw capErr;
      }
    }

    if (captureData?.status !== "COMPLETED") {
      return NextResponse.json(
        {
          success: false,
          message: `PayPal payment not completed (status: ${captureData?.status || "UNKNOWN"}).`,
        },
        { status: 400 }
      );
    }

    const purchaseUnit = captureData.purchase_units?.[0];
    const captureObj = purchaseUnit?.payments?.captures?.[0];
    const captureId = captureObj?.id || orderId;
    const customId = String(purchaseUnit?.custom_id || captureObj?.custom_id || "");
    const [customUserId, customPkgId, customJurisdiction] = customId.split("|");

    const targetUserId = customUserId || dbUser.id;
    const pkg = getSparksPackageById(customPkgId || fallbackPackageId);
    if (!pkg) {
      return NextResponse.json(
        { success: false, message: "Could not resolve Sparks package from PayPal order." },
        { status: 400 }
      );
    }

    const tax = calculateCheckoutTax(pkg.priceUsd, customJurisdiction || body.jurisdiction || "ROW");
    const entitlementReserveUsd = calculateSparksPackReserveUsd(pkg.totalSparks);
    const grossAmountUsd = Number(captureObj?.amount?.value || tax.totalUsd);
    const paypalFeeUsd = Number(
      captureObj?.seller_receivable_breakdown?.paypal_fee?.value ||
        Math.max(0.05, grossAmountUsd * 0.0349 + 0.49).toFixed(2)
    );
    // Keep collected consumption taxes strictly separate from platform net revenue
    const netRevenueUsd = Number(
      Math.max(0, grossAmountUsd - tax.taxAmountUsd - paypalFeeUsd).toFixed(2)
    );

    // 3. Atomically credit SparksWallet & FinancialLedger
    const result = await prisma.$transaction(async (tx) => {
      const doubleCheck = await tx.sparksTransaction.findUnique({
        where: { idempotencyKey: `order_${orderId}` },
        include: { wallet: true },
      });
      if (doubleCheck) {
        return {
          alreadyProcessed: true,
          sparksBalance: doubleCheck.wallet.balanceSparks,
        };
      }

      const wallet = await ensureSparksWallet(targetUserId, tx);
      const newPurchased = wallet.purchasedSparks + pkg.baseSparks;
      const newBonus = wallet.bonusSparks + pkg.bonusSparks;
      const newTotal = newPurchased + newBonus;

      const updatedWallet = await tx.sparksWallet.update({
        where: { id: wallet.id },
        data: {
          purchasedSparks: newPurchased,
          bonusSparks: newBonus,
          balanceSparks: newTotal,
        },
      });

      await tx.sparksTransaction.create({
        data: {
          walletId: wallet.id,
          amount: pkg.totalSparks,
          purchasedUsed: pkg.baseSparks,
          bonusUsed: pkg.bonusSparks,
          type: "PURCHASE",
          status: "COMPLETED",
          idempotencyKey: `order_${orderId}`,
          referenceId: captureId,
          note: `Purchased ${pkg.name} (${pkg.baseSparks} + ${pkg.bonusSparks} bonus Sparks) via PayPal ($${grossAmountUsd.toFixed(2)})`,
        },
      });

      // Record in platform FinancialLedger (only if not already logged)
      const existingLedger = await tx.financialLedger.findUnique({
        where: { paypalTransactionId: captureId },
      });
      if (!existingLedger) {
        await tx.financialLedger.create({
          data: {
            transactionType: "SPARKS_PACK",
            subtotalUsd: tax.subtotalUsd,
            taxAmountUsd: tax.taxAmountUsd,
            taxRate: tax.taxRate,
            taxJurisdiction: tax.jurisdiction,
            grossAmountUsd,
            gatewayFeeUsd: paypalFeeUsd,
            entitlementReserveUsd,
            netPlatformRevenueUsd: netRevenueUsd,
            creatorLiabilityUsd: entitlementReserveUsd,
            paypalTransactionId: captureId,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: targetUserId,
          type: "SYSTEM",
          title: `⚡ +${pkg.totalSparks.toLocaleString()} Sparks Added to Wallet`,
          message: `Thank you for purchasing the ${pkg.name} ($${grossAmountUsd.toFixed(2)} USD). ${pkg.baseSparks.toLocaleString()} purchased Sparks${pkg.bonusSparks > 0 ? ` + ${pkg.bonusSparks.toLocaleString()} bonus Sparks` : ""} are now available in your wallet.`,
          actionTaken: `PayPal Capture #${captureId}`,
          isAppealable: false,
        },
      }).catch(() => {});

      return {
        alreadyProcessed: false,
        sparksBalance: updatedWallet.balanceSparks,
      };
    });

    if (!result.alreadyProcessed && dbUser.email) {
      const receiptTpl = paymentReceiptTemplate({
        title: `Sparks Purchase Confirmed — ${pkg.name}`,
        summary: `Thank you for your purchase! ${pkg.baseSparks.toLocaleString()} purchased Sparks${pkg.bonusSparks > 0 ? ` + ${pkg.bonusSparks.toLocaleString()} bonus Sparks` : ""} have been added to your FicForge wallet.`,
        amountText: `$${grossAmountUsd.toFixed(2)} USD • PayPal #${captureId}`,
      });
      sendFicForgeEmail({
        to: dbUser.email,
        subject: receiptTpl.subject,
        html: receiptTpl.html,
        text: receiptTpl.text,
        sender: "SUPPORT",
        category: "FINANCE",
        templateKey: "SPARKS_PURCHASE_RECEIPT",
        userId: targetUserId,
        idempotencyKey: `sparks-receipt:${captureId}`,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      orderId,
      captureId,
      package: pkg,
      sparksBalance: result.sparksBalance,
      message: `${pkg.totalSparks.toLocaleString()} Sparks credited to your wallet!`,
    });
  } catch (error: any) {
    console.error("PayPal capture order error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to capture PayPal payment." },
      { status: 500 }
    );
  }
}
