import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { ensureSparksWallet, resolveDbUser, grantMonthlyChapterPasses } from "@/lib/walletHelper";
import { getMembershipPlanByTier, MEMBERSHIP_PLANS, mapDbTierToSessionTier } from "@/lib/commerce";
import {
  ensurePayPalBillingPlan,
  getPayPalSubscription,
  cancelPayPalSubscription,
  isPayPalConfigured,
} from "@/lib/paypal";

export async function GET() {
  try {
    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json({
        success: true,
        membership: null,
        plans: MEMBERSHIP_PLANS,
      });
    }

    const membership = await prisma.platformMembership.findUnique({
      where: { userId: dbUser.id },
    });

    return NextResponse.json({
      success: true,
      membership,
      plans: MEMBERSHIP_PLANS,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load membership status." },
      { status: 500 }
    );
  }
}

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
        { success: false, message: "Please sign in to manage memberships." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").toUpperCase();

    // 1. Ensure PayPal Billing Plan exists for selected tier
    if (action === "CREATE_PLAN") {
      const tier = String(body.tier || "").toUpperCase();
      const planMeta = getMembershipPlanByTier(tier);
      if (!planMeta) {
        return NextResponse.json({ success: false, message: "Invalid membership tier." }, { status: 400 });
      }

      const { paypalPlanId, productId } = await ensurePayPalBillingPlan(planMeta.tier);
      return NextResponse.json({
        success: true,
        paypalPlanId,
        productId,
        tier: planMeta.tier,
        plan: planMeta,
        customId: `${dbUser.id}|${planMeta.tier}`,
      });
    }

    // 2. Activate subscription after PayPal JS SDK onApprove
    if (action === "ACTIVATE") {
      const subscriptionId = String(body.subscriptionId || "").trim();
      const tier = String(body.tier || "").toUpperCase();
      const planMeta = getMembershipPlanByTier(tier);

      if (!subscriptionId || !planMeta) {
        return NextResponse.json(
          { success: false, message: "Missing subscriptionId or valid membership tier." },
          { status: 400 }
        );
      }

      // Verify subscription state directly with PayPal
      const ppSub = await getPayPalSubscription(subscriptionId);
      const validStates = ["ACTIVE", "APPROVED", "APPROVAL_PENDING"];
      if (!validStates.includes(ppSub?.status)) {
        return NextResponse.json(
          {
            success: false,
            message: `PayPal subscription status is ${ppSub?.status || "INVALID"}.`,
          },
          { status: 400 }
        );
      }

      const nextBillingRaw = ppSub?.billing_info?.next_billing_time;
      const periodEnd = nextBillingRaw
        ? new Date(nextBillingRaw)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      // Cancel previous different PayPal subscription if user upgraded/switched tiers
      const previous = await prisma.platformMembership.findUnique({
        where: { userId: dbUser.id },
      });
      if (
        previous?.paypalSubscriptionId &&
        previous.paypalSubscriptionId !== subscriptionId &&
        previous.status === "ACTIVE"
      ) {
        await cancelPayPalSubscription(
          previous.paypalSubscriptionId,
          `Switched plan to ${planMeta.name}`
        ).catch(() => {});
      }

      const result = await prisma.$transaction(async (tx) => {
        const membership = await tx.platformMembership.upsert({
          where: { userId: dbUser.id },
          create: {
            userId: dbUser.id,
            tier: planMeta.tier,
            status: "ACTIVE",
            paypalSubscriptionId: subscriptionId,
            monthlySparksStipend: planMeta.totalMonthlySparks,
            promoCreditsBalance: planMeta.promoCredits,
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
          },
          update: {
            tier: planMeta.tier,
            status: "ACTIVE",
            paypalSubscriptionId: subscriptionId,
            monthlySparksStipend: planMeta.totalMonthlySparks,
            promoCreditsBalance:
              planMeta.promoCredits > 0 ? { increment: planMeta.promoCredits } : undefined,
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
          },
        });

        // Credit initial monthly Sparks stipend idempotently
        const idempKey = `sub_${subscriptionId}_init`;
        const alreadyCredited = await tx.sparksTransaction.findUnique({
          where: { idempotencyKey: idempKey },
          include: { wallet: true },
        });

        let finalBalance = 0;
        if (alreadyCredited) {
          finalBalance = alreadyCredited.wallet.balanceSparks;
        } else {
          const wallet = await ensureSparksWallet(dbUser.id, tx);
          const newPurchased = wallet.purchasedSparks + planMeta.monthlyBaseSparks;
          const newBonus = wallet.bonusSparks + planMeta.monthlyBonusSparks;
          const newTotal = newPurchased + newBonus;

          const updatedWallet = await tx.sparksWallet.update({
            where: { id: wallet.id },
            data: {
              purchasedSparks: newPurchased,
              bonusSparks: newBonus,
              balanceSparks: newTotal,
            },
          });
          finalBalance = updatedWallet.balanceSparks;

          await tx.sparksTransaction.create({
            data: {
              walletId: wallet.id,
              amount: planMeta.totalMonthlySparks,
              purchasedUsed: planMeta.monthlyBaseSparks,
              bonusUsed: planMeta.monthlyBonusSparks,
              type: "MEMBERSHIP_STIPEND",
              status: "COMPLETED",
              idempotencyKey: idempKey,
              referenceId: subscriptionId,
              note: `${planMeta.name} Membership Activated (${planMeta.monthlyBaseSparks} + ${planMeta.monthlyBonusSparks} bonus Sparks)`,
            },
          });

          if (planMeta.chapterPasses > 0) {
            await grantMonthlyChapterPasses(
              tx,
              dbUser.id,
              planMeta.tier,
              planMeta.chapterPasses,
              `sub_${subscriptionId}_init`,
              "MEMBERSHIP_SUBSCRIPTION"
            );
          }

          const gross = planMeta.priceUsd;
          const fee = Number((gross * 0.0349 + 0.49).toFixed(2));
          await tx.financialLedger.upsert({
            where: { paypalTransactionId: `sub_init_${subscriptionId}` },
            create: {
              transactionType: "MEMBERSHIP_SUB",
              grossAmountUsd: gross,
              gatewayFeeUsd: fee,
              netPlatformRevenueUsd: Number(Math.max(0, gross - fee).toFixed(2)),
              creatorLiabilityUsd: 0,
              paypalTransactionId: `sub_init_${subscriptionId}`,
            },
            update: {},
          });
        }

        await tx.notification.create({
          data: {
            userId: dbUser.id,
            type: "SYSTEM",
            title: `👑 Welcome to FicForge ${planMeta.name}!`,
            message: `Your monthly ${planMeta.name} membership ($${planMeta.priceUsd.toFixed(2)}/mo) is now active via PayPal Subscription #${subscriptionId}. +${planMeta.totalMonthlySparks.toLocaleString()} Sparks${planMeta.promoCredits > 0 ? ` and ${planMeta.promoCredits} Story Spotlight promo credit(s)` : ""} have been added to your account.`,
            actionTaken: `Subscription Activated (${planMeta.tier})`,
            isAppealable: false,
          },
        }).catch(() => {});

        return { membership, sparksBalance: finalBalance };
      });

      return NextResponse.json({
        success: true,
        membership: result.membership,
        sessionTier: mapDbTierToSessionTier(planMeta.tier),
        sparksBalance: result.sparksBalance,
        message: `${planMeta.name} membership activated! +${planMeta.totalMonthlySparks.toLocaleString()} Sparks credited.`,
      });
    }

    // 3. Cancel active PayPal Subscription
    if (action === "CANCEL") {
      const existing = await prisma.platformMembership.findUnique({
        where: { userId: dbUser.id },
      });

      if (!existing || existing.status !== "ACTIVE") {
        return NextResponse.json(
          { success: false, message: "No active membership found to cancel." },
          { status: 404 }
        );
      }

      if (existing.paypalSubscriptionId) {
        await cancelPayPalSubscription(
          existing.paypalSubscriptionId,
          "Member requested cancellation from FicForge dashboard"
        ).catch((err) => console.warn("PayPal remote cancel notice:", err?.message));
      }

      const updated = await prisma.platformMembership.update({
        where: { id: existing.id },
        data: { status: "CANCELED" },
      });

      return NextResponse.json({
        success: true,
        membership: updated,
        message: "Membership canceled. Recurring PayPal billing has been stopped.",
      });
    }

    return NextResponse.json({ success: false, message: "Unknown subscription action." }, { status: 400 });
  } catch (error: any) {
    console.error("PayPal subscriptions API error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Subscription request failed." },
      { status: 500 }
    );
  }
}
