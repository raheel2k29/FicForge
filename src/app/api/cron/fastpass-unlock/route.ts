import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { settleMaturedCreatorEarnings } from "@/lib/walletHelper";

/**
 * Phase 5.3 & 5.5: Fast Pass Auto-Unlock + Creator Vault 7-Day Holding Settlement Cron Job
 * 1. Converts expired Fast Pass chapters (where fastPassUnlockAt <= now) into free public chapters.
 * 2. Settles matured CreatorVault `pendingHoldingUsd` into `clearedBalanceUsd` across active creators.
 */
async function runScheduledSettlementAndUnlocks() {
  const now = new Date();
  const expiredChapters = await prisma.chapter.findMany({
    where: {
      isFastPass: true,
      fastPassUnlockAt: { lte: now },
    },
    select: {
      id: true,
      title: true,
      chapterNumber: true,
      story: { select: { title: true, slug: true } },
    },
  });

  if (expiredChapters.length > 0) {
    await prisma.chapter.updateMany({
      where: {
        id: { in: expiredChapters.map((c) => c.id) },
      },
      data: {
        isFastPass: false,
        fastPassPriceSparks: 0,
      },
    });
  }

  // Settle matured 7-day holdings for all creators with pending holding balances
  const pendingVaults = await prisma.creatorVault.findMany({
    where: { pendingHoldingUsd: { gt: 0 } },
    select: { userId: true },
  });

  let totalVaultsSettled = 0;
  let totalUsdCleared = 0;

  for (const v of pendingVaults) {
    try {
      const res = await settleMaturedCreatorEarnings(v.userId);
      if (res.settledUsd > 0) {
        totalVaultsSettled += 1;
        totalUsdCleared = Number((totalUsdCleared + res.settledUsd).toFixed(2));
      }
    } catch (err) {
      console.warn("Vault settlement warning for user", v.userId, err);
    }
  }

  return {
    unlockedCount: expiredChapters.length,
    chapters: expiredChapters.map((c) => ({
      id: c.id,
      story: c.story.title,
      chapterNumber: c.chapterNumber,
      title: c.title,
    })),
    vaultSettlement: {
      checkedVaults: pendingVaults.length,
      settledVaults: totalVaultsSettled,
      clearedUsd: totalUsdCleared,
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ success: false, message: "Unauthorized cron trigger." }, { status: 401 });
    }

    const result = await runScheduledSettlementAndUnlocks();
    return NextResponse.json({
      success: true,
      ranAt: new Date().toISOString(),
      ...result,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Scheduled Fast Pass & Vault cron failed." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
