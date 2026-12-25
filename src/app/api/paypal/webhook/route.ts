import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPayPalWebhookSignature } from "@/lib/paypal";
import { ensureSparksWallet, grantMonthlyChapterPasses } from "@/lib/walletHelper";
import { getMembershipPlanByTier } from "@/lib/commerce";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let event: any;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, message: "Invalid JSON payload" }, { status: 400 });
    }

    const isValid = await verifyPayPalWebhookSignature({
      transmissionId: req.headers.get("paypal-transmission-id"),
      transmissionTime: req.headers.get("paypal-transmission-time"),
      certUrl: req.headers.get("paypal-cert-url"),
      authAlgo: req.headers.get("paypal-auth-algo"),
      transmissionSig: req.headers.get("paypal-transmission-sig"),
      webhookEvent: event,
    });

    if (!isValid) {
      return NextResponse.json({ success: false, message: "Invalid webhook signature" }, { status: 401 });
    }

    const eventType = String(event?.event_type || "");
    const resource = event?.resource || {};

    // 1. Recurring Subscription Payment Renewed
    if (eventType === "PAYMENT.SALE.COMPLETED" && resource?.billing_agreement_id) {
      const subId = String(resource.billing_agreement_id);
      const saleId = String(resource.id || event.id);
      const membership = await prisma.platformMembership.findUnique({
        where: { paypalSubscriptionId: subId },
      });

      if (membership) {
        const planMeta = getMembershipPlanByTier(membership.tier);
        const idempKey = `sale_${saleId}`;
        const existingTx = await prisma.sparksTransaction.findUnique({
          where: { idempotencyKey: idempKey },
        });

        if (!existingTx && planMeta) {
          await prisma.$transaction(async (tx) => {
            const wallet = await ensureSparksWallet(membership.userId, tx);
            const newPurchased = wallet.purchasedSparks + planMeta.monthlyBaseSparks;
            const newBonus = wallet.bonusSparks + planMeta.monthlyBonusSparks;
            await tx.sparksWallet.update({
              where: { id: wallet.id },
              data: {
                purchasedSparks: newPurchased,
                bonusSparks: newBonus,
                balanceSparks: newPurchased + newBonus,
              },
            });

            await tx.sparksTransaction.create({
              data: {
                walletId: wallet.id,
                amount: planMeta.totalMonthlySparks,
                purchasedUsed: planMeta.monthlyBaseSparks,
                bonusUsed: planMeta.monthlyBonusSparks,
                type: "MEMBERSHIP_STIPEND",
                status: "COMPLETED",
                idempotencyKey: idempKey,
                referenceId: saleId,
                note: `Monthly ${planMeta.name} renewal stipend (+${planMeta.totalMonthlySparks} Sparks)`,
              },
            });

            if (planMeta.chapterPasses > 0) {
              await grantMonthlyChapterPasses(
                tx,
                membership.userId,
                planMeta.tier,
                planMeta.chapterPasses,
                `sale_${saleId}`,
                "MEMBERSHIP_RENEWAL"
              );
            }

            await tx.platformMembership.update({
              where: { id: membership.id },
              data: {
                status: "ACTIVE",
                promoCreditsBalance:
                  planMeta.promoCredits > 0 ? { increment: planMeta.promoCredits } : undefined,
                currentPeriodStart: new Date(),
                currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
              },
            });

            const gross = Number(resource?.amount?.total || planMeta.priceUsd);
            const fee = Number(resource?.transaction_fee?.value || (gross * 0.0349 + 0.49).toFixed(2));
            await tx.financialLedger.upsert({
              where: { paypalTransactionId: saleId },
              create: {
                transactionType: "MEMBERSHIP_SUB",
                grossAmountUsd: gross,
                gatewayFeeUsd: fee,
                netPlatformRevenueUsd: Number(Math.max(0, gross - fee).toFixed(2)),
                creatorLiabilityUsd: 0,
                paypalTransactionId: saleId,
              },
              update: {},
            });
          });
        }
      }
    }

    // 2. Subscription Canceled / Suspended / Expired
    if (
      eventType === "BILLING.SUBSCRIPTION.CANCELLED" ||
      eventType === "BILLING.SUBSCRIPTION.SUSPENDED" ||
      eventType === "BILLING.SUBSCRIPTION.EXPIRED"
    ) {
      const subId = String(resource?.id || "");
      if (subId) {
        const nextStatus =
          eventType === "BILLING.SUBSCRIPTION.SUSPENDED"
            ? "PAST_DUE"
            : eventType === "BILLING.SUBSCRIPTION.EXPIRED"
            ? "EXPIRED"
            : "CANCELED";

        await prisma.platformMembership.updateMany({
          where: { paypalSubscriptionId: subId },
          data: { status: nextStatus },
        });
      }
    }

    // 3. Creator Payout Item Succeeded / Failed
    if (
      eventType === "PAYMENT.PAYOUTS-ITEM.SUCCEEDED" ||
      eventType === "PAYMENT.PAYOUTS-ITEM.FAILED"
    ) {
      const senderItemId = String(resource?.payout_item?.sender_item_id || "");
      if (senderItemId) {
        const status = eventType === "PAYMENT.PAYOUTS-ITEM.SUCCEEDED" ? "COMPLETED" : "FAILED";
        await prisma.payoutRequest.updateMany({
          where: { id: senderItemId },
          data: {
            status,
            processedAt: new Date(),
          },
        });
      }
    }

    return NextResponse.json({ success: true, received: eventType });
  } catch (error: any) {
    console.error("PayPal webhook handler error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Webhook error" },
      { status: 500 }
    );
  }
}
