import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import {
  resolveDbUser,
  ensureSparksWallet,
  ensureCreatorVault,
  deductSpendableSparks,
  deductChapterPassUnits,
  reconcileActiveChapterPasses,
  formatHalfPassUnits,
  creditCreatorEarnings,
  settleMaturedCreatorEarnings,
  PASS_HALF_SPARKS,
  PASS_FULL_SPARKS,
} from "@/lib/walletHelper";
import {
  CREATOR_SPLIT_RATIO,
  MIN_FAST_PASS_SPARKS,
  MIN_PAYOUT_THRESHOLD_USD,
  SPARK_USD_RATE,
} from "@/lib/commerce";
import { isStoryPaidEligible } from "@/lib/storyPaidHelper";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const includeCreators = searchParams.get("includeCreators") === "1";

    let creatorsList: Array<{ name: string; username: string; avatarUrl: string; worksCount: number }> | undefined;
    if (includeCreators) {
      const dbUsers = await prisma.user.findMany({
        where: {
          role: { in: ["READER", "CREATOR"] },
          stories: {
            some: {
              status: { not: "DRAFT" },
            },
          },
        },
        select: {
          username: true,
          profile: { select: { displayName: true, avatarUrl: true } },
          _count: {
            select: {
              stories: { where: { status: { not: "DRAFT" } } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      creatorsList = dbUsers.map((u) => ({
        name: u.profile?.displayName || u.username,
        username: u.username,
        avatarUrl:
          u.profile?.avatarUrl ||
          "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
        worksCount: u._count?.stories || 0,
      }));
    }

    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, creators: creatorsList, message: "Authentication required." },
        { status: 401 }
      );
    }

    // Auto-settle matured 7-day holdings & reconcile active Chapter Passes (with pre-expiry alert)
    await settleMaturedCreatorEarnings(dbUser.id).catch(() => {});
    const passStatus = await reconcileActiveChapterPasses(dbUser.id).catch(() => ({
      halfPassUnits: 0,
      activeGrants: [],
      nextExpiryAt: null,
    }));

    const [wallet, vault] = await Promise.all([
      ensureSparksWallet(dbUser.id),
      ensureCreatorVault(dbUser.id),
    ]);

    const [transactions, membership, unlocks] = await Promise.all([
      prisma.sparksTransaction.findMany({
        where: { walletId: wallet.id },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.platformMembership.findUnique({
        where: { userId: dbUser.id },
      }),
      prisma.fastPassUnlock.findMany({
        where: { userId: dbUser.id },
        orderBy: { unlockedAt: "desc" },
        select: {
          id: true,
          chapterId: true,
          sparksSpent: true,
          unlockedAt: true,
          chapter: {
            select: {
              slug: true,
              title: true,
              chapterNumber: true,
              story: {
                select: {
                  title: true,
                  slug: true,
                  coverImageUrl: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const clearedUsd = Number(vault.clearedBalanceUsd);
    const pendingUsd = Number(vault.pendingHoldingUsd);

    return NextResponse.json({
      success: true,
      creators: creatorsList,
      wallet: {
        id: wallet.id,
        balanceSparks: wallet.balanceSparks,
        purchasedSparks: wallet.purchasedSparks,
        bonusSparks: wallet.bonusSparks,
        earnedSparks: wallet.earnedSparks,
        halfPassUnits: passStatus.halfPassUnits,
        chapterPassesDisplay: formatHalfPassUnits(passStatus.halfPassUnits),
        nextPassExpiryAt: passStatus.nextExpiryAt ? passStatus.nextExpiryAt.toISOString() : null,
        totalEarnedSparks: wallet.totalEarnedSparks,
        totalSpentSparks: wallet.totalSpentSparks,
      },
      vault: {
        id: vault.id,
        clearedBalanceUsd: clearedUsd,
        pendingHoldingUsd: pendingUsd,
        paypalEmail: vault.paypalEmail || dbUser.email,
        hasSavedPayPalEmail: Boolean(vault.paypalEmail),
        isEligibleForPayout: clearedUsd >= MIN_PAYOUT_THRESHOLD_USD,
        thresholdUsd: MIN_PAYOUT_THRESHOLD_USD,
        splitRatio: CREATOR_SPLIT_RATIO,
      },
      membership,
      unlockedChapterIds: unlocks.map((u) => u.chapterId),
      unlockedChapterKeys: unlocks.map((u) => `${u.chapter.story.slug}/${u.chapter.slug}`),
      unlockedChapterSlugs: unlocks.map((u) => u.chapter.slug),
      unlockedChapters: unlocks.map((u) => ({
        id: u.id,
        chapterId: u.chapterId,
        chapterSlug: u.chapter.slug,
        chapterTitle: u.chapter.title || `Chapter ${u.chapter.chapterNumber}`,
        chapterNumber: u.chapter.chapterNumber,
        storyTitle: u.chapter.story.title,
        storySlug: u.chapter.story.slug,
        storyCoverUrl: u.chapter.story.coverImageUrl || null,
        sparksSpent: u.sparksSpent,
        unlockedAt: u.unlockedAt.toISOString(),
      })),
      transactions: transactions.map((t) => ({
        id: t.id,
        amount: t.amount,
        purchasedUsed: t.purchasedUsed,
        bonusUsed: t.bonusUsed,
        creatorUsd: t.creatorUsd !== null && t.creatorUsd !== undefined ? Number(t.creatorUsd) : null,
        clearsAt: t.clearsAt ? t.clearsAt.toISOString() : null,
        clearedAt: t.clearedAt ? t.clearedAt.toISOString() : null,
        type: t.type,
        status: t.status,
        note: t.note,
        referenceId: t.referenceId,
        createdAt: t.createdAt.toISOString(),
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load wallet." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    const senderUser = await resolveDbUser(session);
    if (!senderUser) {
      return NextResponse.json(
        { success: false, message: "Please sign in to spend Sparks." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").toUpperCase();

    // ====================================================
    // 1. TIP CREATOR WITH SPARKS (82% Creator Vault Split)
    // ====================================================
    if (action === "TIP_CREATOR") {
      const targetUsername = String(body.creatorUsername || "").trim();
      const targetUserId = String(body.creatorId || "").trim();
      const amount = Math.floor(Number(body.amount) || 0);
      const storyId = typeof body.storyId === "string" && body.storyId.trim() ? body.storyId.trim() : null;
      const storySlug = typeof body.storySlug === "string" && body.storySlug.trim() ? body.storySlug.trim() : null;
      const storyTitle = typeof body.storyTitle === "string" && body.storyTitle.trim() ? body.storyTitle.trim() : null;

      if (amount < 10) {
        return NextResponse.json(
          { success: false, message: "Minimum tip amount is 10 Sparks." },
          { status: 400 }
        );
      }

      if (!targetUsername && !targetUserId) {
        return NextResponse.json(
          { success: false, message: "Creator identifier is required." },
          { status: 400 }
        );
      }

      const recipient = await prisma.user.findFirst({
        where: {
          OR: [
            ...(targetUserId ? [{ id: targetUserId }] : []),
            ...(targetUsername
              ? [{ username: { equals: targetUsername, mode: "insensitive" as const } }]
              : []),
          ],
        },
        include: { profile: true },
      });

      if (!recipient) {
        return NextResponse.json(
          { success: false, message: "Creator account not found in database." },
          { status: 404 }
        );
      }

      if (recipient.id === senderUser.id) {
        return NextResponse.json(
          { success: false, message: "You cannot send Sparks tips to your own account." },
          { status: 400 }
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedSenderWallet = await deductSpendableSparks(tx, senderUser.id, amount);

        await tx.sparksTransaction.create({
          data: {
            walletId: updatedSenderWallet.id,
            amount: -amount,
            purchasedUsed: updatedSenderWallet.purchasedUsed,
            bonusUsed: updatedSenderWallet.bonusUsed,
            type: "TIP_AUTHOR",
            status: "COMPLETED",
            referenceId: recipient.id,
            note: `Sent ${amount} Sparks tip to @${recipient.username}`,
          },
        });

        const tipRef = `tip_${senderUser.id}_${Date.now()}`;
        const { creatorUsd } = await creditCreatorEarnings(
          tx,
          recipient.id,
          amount,
          "TIP_AUTHOR",
          tipRef,
          `Received ${amount} Sparks tip from @${senderUser.username} ($${(amount * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(2)} creator share)`,
          {
            purchasedUsed: updatedSenderWallet.purchasedUsed,
            bonusUsed: updatedSenderWallet.bonusUsed,
          }
        );

        await tx.notification
          .create({
            data: {
              userId: recipient.id,
              type: "SYSTEM",
              title: `⚡ You received ${amount.toLocaleString()} Sparks from @${senderUser.username}!`,
              message: `@${senderUser.username} sent you ${amount.toLocaleString()} Sparks${storyTitle ? ` on "${storyTitle}"` : " in creator support"}! Your Creator Vault has been allocated $${creatorUsd.toFixed(2)} USD (82% creator split) in the 7-day holding buffer.`,
              ...(storyId ? { storyId } : {}),
              ...(storyTitle ? { storyTitle } : {}),
              ...(storySlug ? { storySlug } : {}),
              actionTaken: `Creator Tip Received (+${amount} ⚡)`,
              isAppealable: false,
            },
          })
          .catch(() => {});

        await tx.notification
          .create({
            data: {
              userId: senderUser.id,
              type: "SYSTEM",
              title: `💸 Sent ${amount.toLocaleString()} Sparks to @${recipient.username}`,
              message: `You supported ${recipient.profile?.displayName || `@${recipient.username}`}${storyTitle ? ` on "${storyTitle}"` : ""} with ${amount.toLocaleString()} Sparks. Remaining spendable balance: ${updatedSenderWallet.balanceSparks.toLocaleString()} Sparks.`,
              ...(storyId ? { storyId } : {}),
              ...(storyTitle ? { storyTitle } : {}),
              ...(storySlug ? { storySlug } : {}),
              actionTaken: `Creator Tip Sent (-${amount} ⚡)`,
              isAppealable: false,
            },
          })
          .catch(() => {});

        return {
          newSenderBalance: updatedSenderWallet.balanceSparks,
          creatorUsd,
        };
      });

      return NextResponse.json({
        success: true,
        sparksBalance: result.newSenderBalance,
        creatorCreditedUsd: result.creatorUsd,
        message: `Successfully sent ${amount.toLocaleString()} Sparks to ${recipient.profile?.displayName || `@${recipient.username}`}!`,
      });
    }

    // ====================================================
    // 2. UNLOCK FAST PASS CHAPTER (Original Fiction Only)
    // ====================================================
    if (action === "UNLOCK_FAST_PASS") {
      const chapterId = String(body.chapterId || "").trim();
      const storySlug = String(body.storySlug || "").trim();
      const chapterSlug = String(body.chapterSlug || "").trim();

      let chapter = chapterId
        ? await prisma.chapter.findUnique({
            where: { id: chapterId },
            include: { story: true },
          })
        : null;

      if (!chapter && storySlug && chapterSlug) {
        chapter = await prisma.chapter.findFirst({
          where: {
            slug: chapterSlug,
            story: { slug: storySlug },
          },
          include: { story: true },
        });
      }

      if (!chapter || !chapter.story) {
        return NextResponse.json({ success: false, message: "Chapter not found." }, { status: 404 });
      }

      if (!isStoryPaidEligible(chapter.story.classification, chapter.story.rating)) {
        const wallet = await ensureSparksWallet(senderUser.id);
        return NextResponse.json({
          success: true,
          unlocked: true,
          sparksBalance: wallet.balanceSparks,
          chapterContent: chapter.content ? [chapter.content] : [],
          message: "This chapter is free to read (no Sparks deducted).",
        });
      }

      if (!chapter.isFastPass || (chapter.fastPassUnlockAt && chapter.fastPassUnlockAt <= new Date())) {
        return NextResponse.json({
          success: true,
          unlocked: true,
          chapterContent: chapter.content ? [chapter.content] : [],
          message: "Chapter is already freely unlocked.",
        });
      }

      const existingUnlock = await prisma.fastPassUnlock.findUnique({
        where: { userId_chapterId: { userId: senderUser.id, chapterId: chapter.id } },
      });
      if (existingUnlock) {
        const wallet = await ensureSparksWallet(senderUser.id);
        return NextResponse.json({
          success: true,
          unlocked: true,
          sparksBalance: wallet.balanceSparks,
          chapterContent: chapter.content ? [chapter.content] : [],
          message: "Chapter already unlocked on your account.",
        });
      }

      const priceSparks = Math.max(MIN_FAST_PASS_SPARKS, chapter.fastPassPriceSparks || 50);
      const rawMode = String(body.paymentMode || "ALL_SPARKS").toUpperCase();
      const paymentMode: "ALL_SPARKS" | "HALF_PASS" | "FULL_PASS" =
        rawMode === "HALF_PASS" || rawMode === "FULL_PASS" ? rawMode : "ALL_SPARKS";

      const passUnitsToUse = paymentMode === "FULL_PASS" ? 2 : paymentMode === "HALF_PASS" ? 1 : 0;
      const maxCoverage =
        paymentMode === "FULL_PASS"
          ? PASS_FULL_SPARKS
          : paymentMode === "HALF_PASS"
          ? PASS_HALF_SPARKS
          : 0;
      const passCoveredSparks = Math.min(priceSparks, maxCoverage);
      const sparksToDeduct = Math.max(0, priceSparks - passCoveredSparks);

      const result = await prisma.$transaction(async (tx) => {
        let remainingPassUnits = 0;
        if (passUnitsToUse > 0) {
          const passRes = await deductChapterPassUnits(tx, senderUser.id, passUnitsToUse);
          remainingPassUnits = passRes.remainingUnits;
        } else {
          const recon = await reconcileActiveChapterPasses(senderUser.id, tx);
          remainingPassUnits = recon.halfPassUnits;
        }

        const updatedWallet =
          sparksToDeduct > 0
            ? await deductSpendableSparks(tx, senderUser.id, sparksToDeduct)
            : {
                ...(await ensureSparksWallet(senderUser.id, tx)),
                purchasedUsed: 0,
                bonusUsed: 0,
              };

        const expectedCreatorUsd = Number(
          (priceSparks * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(3)
        );

        const paymentNote =
          passUnitsToUse > 0 && sparksToDeduct > 0
            ? `Unlocked Fast Pass: "${chapter.story.title}" — Ch. ${chapter.chapterNumber} (${formatHalfPassUnits(passUnitsToUse)} + ${sparksToDeduct} Sparks)`
            : passUnitsToUse > 0
            ? `Unlocked Fast Pass: "${chapter.story.title}" — Ch. ${chapter.chapterNumber} (${formatHalfPassUnits(passUnitsToUse)})`
            : `Unlocked Fast Pass: "${chapter.story.title}" — Ch. ${chapter.chapterNumber}`;

        await tx.sparksTransaction.create({
          data: {
            walletId: updatedWallet.id,
            amount: -sparksToDeduct,
            purchasedUsed: updatedWallet.purchasedUsed,
            bonusUsed: updatedWallet.bonusUsed,
            halfPassUnitsUsed: passUnitsToUse,
            type: "FAST_PASS_UNLOCK",
            status: "COMPLETED",
            referenceId: chapter.id,
            note: paymentNote,
          },
        });

        await tx.fastPassUnlock.create({
          data: {
            userId: senderUser.id,
            chapterId: chapter.id,
            sparksSpent: sparksToDeduct,
            halfPassUnitsUsed: passUnitsToUse,
            creatorUsd: expectedCreatorUsd,
          },
        });

        const { creatorUsd } = await creditCreatorEarnings(
          tx,
          chapter.story.authorId,
          priceSparks,
          "FAST_PASS_UNLOCK",
          chapter.id,
          `Fast Pass unlock on "${chapter.story.title}" Ch. ${chapter.chapterNumber} by @${senderUser.username}`,
          {
            purchasedUsed: updatedWallet.purchasedUsed,
            bonusUsed: updatedWallet.bonusUsed,
            halfPassUnitsUsed: passUnitsToUse,
          }
        );

        const chapterLabel = chapter.title ? `Ch. ${chapter.chapterNumber}: ${chapter.title}` : `Chapter ${chapter.chapterNumber}`;
        const storyLabel = `${chapter.story.title} — ${chapterLabel}`;

        await tx.notification.create({
          data: {
            userId: chapter.story.authorId,
            type: "SYSTEM",
            title: `📖⚡ Fast Pass Unlocked: ${chapterLabel} (+${priceSparks} Sparks value)`,
            message: `@${senderUser.username} unlocked ${chapterLabel} of "${chapter.story.title}" early. Your Creator Vault was credited $${creatorUsd.toFixed(3)} USD (82% creator split) in the 7-day holding buffer.`,
            storyId: chapter.story.id,
            storyTitle: storyLabel,
            storySlug: chapter.story.slug,
            actionTaken: `Fast Pass Chapter Unlock (+$${creatorUsd.toFixed(3)})`,
            isAppealable: false,
          },
        });

        await tx.notification.create({
          data: {
            userId: senderUser.id,
            type: "SYSTEM",
            title: `🔓 Unlocked ${chapterLabel} (${passUnitsToUse > 0 ? formatHalfPassUnits(passUnitsToUse) : ""}${passUnitsToUse > 0 && sparksToDeduct > 0 ? " + " : ""}${sparksToDeduct > 0 ? `${sparksToDeduct} Sparks` : ""})`,
            message: `You unlocked ${chapterLabel} of "${chapter.story.title}". Remaining balance: ${updatedWallet.balanceSparks.toLocaleString()} Sparks, ${formatHalfPassUnits(remainingPassUnits)}.`,
            storyId: chapter.story.id,
            storyTitle: storyLabel,
            storySlug: chapter.story.slug,
            actionTaken: `Fast Pass Unlocked`,
            isAppealable: false,
          },
        });

        return {
          newBalance: updatedWallet.balanceSparks,
          halfPassUnits: remainingPassUnits,
        };
      });

      return NextResponse.json({
        success: true,
        unlocked: true,
        sparksBalance: result.newBalance,
        halfPassUnits: result.halfPassUnits,
        chapterContent: chapter.content ? [chapter.content] : [],
        message: `Unlocked Chapter ${chapter.chapterNumber}!`,
      });
    }

    return NextResponse.json({ success: false, message: "Unknown wallet action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Wallet transaction failed." },
      { status: 400 }
    );
  }
}
