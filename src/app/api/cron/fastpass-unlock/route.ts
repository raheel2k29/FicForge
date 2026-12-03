import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Phase 5.3: Fast Pass 7-Day Auto-Unlock Cron Job
 * Automatically converts expired Fast Pass chapters (where fastPassUnlockAt <= now)
 * into free public chapters for all readers.
 */
async function runFastPassUnlock() {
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

  if (expiredChapters.length === 0) {
    return { unlockedCount: 0, chapters: [] };
  }

  await prisma.chapter.updateMany({
    where: {
      id: { in: expiredChapters.map((c) => c.id) },
    },
    data: {
      isFastPass: false,
      fastPassPriceSparks: 0,
    },
  });

  return {
    unlockedCount: expiredChapters.length,
    chapters: expiredChapters.map((c) => ({
      id: c.id,
      story: c.story.title,
      chapterNumber: c.chapterNumber,
      title: c.title,
    })),
  };
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ success: false, message: "Unauthorized cron trigger." }, { status: 401 });
    }

    const result = await runFastPassUnlock();
    return NextResponse.json({
      success: true,
      ranAt: new Date().toISOString(),
      ...result,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Fast Pass auto-unlock failed." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
