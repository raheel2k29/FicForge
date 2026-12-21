import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { getStaffRecipientEmails, sendFicForgeEmail } from "@/lib/mailer";
import { moderationOrAdminAlertTemplate, paymentReceiptTemplate } from "@/lib/emailTemplates";
import {
  resolveDbUser,
  ensureCreatorVault,
  ensureSparksWallet,
  computeSpendableSparks,
  settleMaturedCreatorEarnings,
  convertClearedVaultToSpendableSparks,
} from "@/lib/walletHelper";
import {
  CREATOR_SPLIT_RATIO,
  MIN_PAYOUT_THRESHOLD_USD,
  MIN_PAYOUT_THRESHOLD_SPARKS,
  SPARK_USD_RATE,
} from "@/lib/commerce";

export async function GET() {
  try {
    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    // Automatically settle any matured 7-day holdings into `clearedBalanceUsd`
    await settleMaturedCreatorEarnings(dbUser.id).catch(() => {});

    const [wallet, vault] = await Promise.all([
      ensureSparksWallet(dbUser.id),
      ensureCreatorVault(dbUser.id),
    ]);

    const [payouts, recentEarnings] = await Promise.all([
      prisma.payoutRequest.findMany({
        where: { creatorVaultId: vault.id },
        orderBy: { requestedAt: "desc" },
        take: 25,
      }),
      prisma.sparksTransaction.findMany({
        where: {
          walletId: wallet.id,
          type: { in: ["TIP_AUTHOR", "FAST_PASS_UNLOCK"] },
          amount: { gt: 0 },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    const clearedUsd = Number(vault.clearedBalanceUsd);
    const pendingUsd = Number(vault.pendingHoldingUsd);

    return NextResponse.json({
      success: true,
      vault: {
        id: vault.id,
        clearedBalanceUsd: clearedUsd,
        pendingHoldingUsd: pendingUsd,
        paypalEmail: vault.paypalEmail || dbUser.email,
        hasSavedPayPalEmail: Boolean(vault.paypalEmail),
        isEligibleForPayout: clearedUsd >= MIN_PAYOUT_THRESHOLD_USD,
        thresholdUsd: MIN_PAYOUT_THRESHOLD_USD,
        thresholdSparks: MIN_PAYOUT_THRESHOLD_SPARKS,
        splitRatio: CREATOR_SPLIT_RATIO,
      },
      wallet: {
        earnedSparks: wallet.earnedSparks,
        totalEarnedSparks: wallet.totalEarnedSparks,
        balanceSparks: wallet.balanceSparks,
        purchasedSparks: wallet.purchasedSparks,
        bonusSparks: wallet.bonusSparks,
      },
      payouts: payouts.map((p) => ({
        id: p.id,
        amountUsd: Number(p.amountUsd),
        sparksDeducted: p.sparksDeducted,
        status: p.status,
        paypalPayoutBatchId: p.paypalPayoutBatchId,
        requestedAt: p.requestedAt.toISOString(),
        processedAt: p.processedAt?.toISOString() || null,
      })),
      recentEarnings: recentEarnings.map((e) => ({
        id: e.id,
        amountSparks: e.amount,
        purchasedUsed: e.purchasedUsed,
        bonusUsed: e.bonusUsed,
        creatorUsd:
          e.creatorUsd !== null && e.creatorUsd !== undefined
            ? Number(e.creatorUsd)
            : Number((e.amount * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(3)),
        clearsAt: e.clearsAt ? e.clearsAt.toISOString() : null,
        clearedAt: e.clearedAt ? e.clearedAt.toISOString() : null,
        type: e.type,
        note: e.note,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load creator vault." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").toUpperCase();

    if (action === "SAVE_PAYPAL_EMAIL") {
      const paypalEmail = String(body.paypalEmail || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(paypalEmail)) {
        return NextResponse.json(
          { success: false, message: "Please enter a valid PayPal email address." },
          { status: 400 }
        );
      }

      const vault = await ensureCreatorVault(dbUser.id);
      const updated = await prisma.creatorVault.update({
        where: { id: vault.id },
        data: { paypalEmail },
      });

      return NextResponse.json({
        success: true,
        paypalEmail: updated.paypalEmail,
        message: `PayPal payout email saved (${updated.paypalEmail}).`,
      });
    }

    if (action === "CONVERT_TO_SPARKS") {
      const requestedUsd = Number(body.amountUsd || 0);
      const conversion = await convertClearedVaultToSpendableSparks(dbUser.id, requestedUsd);
      return NextResponse.json({
        success: true,
        sparksCredited: conversion.sparksCredited,
        usdConverted: conversion.usdConverted,
        sparksBalance: conversion.newSpendableBalance,
        clearedBalanceUsd: conversion.newClearedUsd,
        message: `Converted $${conversion.usdConverted.toFixed(2)} USD into ${conversion.sparksCredited.toLocaleString()} spendable Sparks!`,
      });
    }

    if (action === "REQUEST_PAYOUT") {
      await settleMaturedCreatorEarnings(dbUser.id).catch(() => {});

      const paypalEmail = String(body.paypalEmail || "").trim();
      const requestedUsd = Number(body.amountUsd || 0);

      const vault = await ensureCreatorVault(dbUser.id);
      const targetEmail = paypalEmail || vault.paypalEmail;
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
        return NextResponse.json(
          { success: false, message: "Please save a valid PayPal email address before requesting withdrawal." },
          { status: 400 }
        );
      }

      const clearedUsd = Number(vault.clearedBalanceUsd);
      const withdrawAmount =
        requestedUsd > 0
          ? Number(requestedUsd.toFixed(2))
          : Math.floor(clearedUsd * 100) / 100;

      if (clearedUsd < MIN_PAYOUT_THRESHOLD_USD) {
        return NextResponse.json(
          {
            success: false,
            message: `Minimum payout threshold is $${MIN_PAYOUT_THRESHOLD_USD.toFixed(2)} USD cleared balance. Your current cleared balance is $${clearedUsd.toFixed(2)}.`,
          },
          { status: 400 }
        );
      }

      if (withdrawAmount < MIN_PAYOUT_THRESHOLD_USD || withdrawAmount > clearedUsd) {
        return NextResponse.json(
          {
            success: false,
            message: `Withdrawal amount must be between $${MIN_PAYOUT_THRESHOLD_USD.toFixed(2)} and $${clearedUsd.toFixed(2)}.`,
          },
          { status: 400 }
        );
      }

      const sparksEquivalent = Math.round(withdrawAmount / (SPARK_USD_RATE * CREATOR_SPLIT_RATIO));

      const payout = await prisma.$transaction(async (tx) => {
        const freshVault = await tx.creatorVault.findUnique({ where: { id: vault.id } });
        if (!freshVault || Number(freshVault.clearedBalanceUsd) < withdrawAmount) {
          throw new Error("Insufficient cleared USD balance in Creator Vault.");
        }

        const newCleared = Number((Number(freshVault.clearedBalanceUsd) - withdrawAmount).toFixed(3));
        await tx.creatorVault.update({
          where: { id: vault.id },
          data: {
            paypalEmail: targetEmail,
            clearedBalanceUsd: newCleared,
            isEligibleForPayout: newCleared >= MIN_PAYOUT_THRESHOLD_USD,
          },
        });

        const wallet = await ensureSparksWallet(dbUser.id, tx);
        const deductEarned = Math.min(wallet.earnedSparks, sparksEquivalent);
        if (deductEarned > 0) {
          await tx.sparksWallet.update({
            where: { id: wallet.id },
            data: {
              earnedSparks: wallet.earnedSparks - deductEarned,
              balanceSparks: computeSpendableSparks(wallet),
            },
          });
        }

        const reqRow = await tx.payoutRequest.create({
          data: {
            creatorVaultId: vault.id,
            amountUsd: withdrawAmount,
            sparksDeducted: deductEarned,
            status: "PENDING",
          },
        });

        await tx.notification
          .create({
            data: {
              userId: dbUser.id,
              type: "SYSTEM",
              title: `💸 Withdrawal Request Queued ($${withdrawAmount.toFixed(2)} USD)`,
              message: `Your withdrawal request of $${withdrawAmount.toFixed(2)} USD to PayPal (${targetEmail}) has been queued for the next semi-monthly payout batch (1st & 15th).`,
              actionTaken: `Payout Request #${reqRow.id.slice(-8)}`,
              isAppealable: false,
            },
          })
          .catch(() => {});

        return reqRow;
      });

      const creatorReceipt = paymentReceiptTemplate({
        title: "Creator Withdrawal Request Queued",
        summary: `Your withdrawal request to PayPal (${targetEmail}) has been queued for the next payout batch.`,
        amountText: `$${withdrawAmount.toFixed(2)} USD • Request #${payout.id.slice(-8)}`,
      });
      const adminAlert = moderationOrAdminAlertTemplate({
        badge: "PAYOUT REQUEST",
        title: `Creator Payout Requested: $${withdrawAmount.toFixed(2)} USD`,
        details: `Creator: @${dbUser.username} (${dbUser.email})\nPayPal Destination: ${targetEmail}\nRequest ID: ${payout.id}`,
        ctaLabel: "Review in Finance Desk",
        ctaPath: "/admin",
      });
      getStaffRecipientEmails("ADMIN")
        .then((adminEmails) =>
          Promise.allSettled([
            sendFicForgeEmail({
              to: dbUser.email,
              subject: creatorReceipt.subject,
              html: creatorReceipt.html,
              text: creatorReceipt.text,
              sender: "SUPPORT",
              category: "FINANCE",
              templateKey: "PAYOUT_REQUEST_CREATOR",
              userId: dbUser.id,
              idempotencyKey: `payout-req-creator:${payout.id}`,
            }),
            sendFicForgeEmail({
              to: adminEmails,
              subject: adminAlert.subject,
              html: adminAlert.html,
              text: adminAlert.text,
              sender: "ADMIN",
              category: "ADMIN",
              templateKey: "PAYOUT_REQUEST_ADMIN",
              idempotencyKey: `payout-req-admin:${payout.id}`,
            }),
          ])
        )
        .catch(() => {});

      return NextResponse.json({
        success: true,
        payout: {
          id: payout.id,
          amountUsd: Number(payout.amountUsd),
          status: payout.status,
          requestedAt: payout.requestedAt.toISOString(),
        },
        message: `Withdrawal request for $${withdrawAmount.toFixed(2)} USD queued for PayPal payout!`,
      });
    }

    return NextResponse.json({ success: false, message: "Unknown creator vault action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Creator vault operation failed." },
      { status: 400 }
    );
  }
}
