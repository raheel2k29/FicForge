import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";
import { ACHIEVEMENT_BADGES } from "@/lib/badges";
import { recordAuditLog } from "@/lib/auditLogger";

let badgeTablesEnsured = false;
async function ensureBadgeTables() {
  if (badgeTablesEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "showcasedBadgeIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "UserBadge" (
        "id" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "badgeId" TEXT NOT NULL,
        "awardedBy" TEXT NOT NULL DEFAULT 'SYSTEM',
        "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UserBadge_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "UserBadge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UserBadge_userId_badgeId_key" ON "UserBadge"("userId", "badgeId");
    `);
    badgeTablesEnsured = true;
  } catch (e) {
    console.warn("ensureBadgeTables warning:", e);
  }
}

async function evaluateUserMetricsAndAward(userId: string) {
  const [
    user,
    publishedStories,
    readingHistory,
    wallet,
    membership,
    commentsCount,
    followersCount,
    existingBadges,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    }),
    prisma.story.findMany({
      where: { authorId: userId, status: { not: "DRAFT" } },
      include: { chapters: { select: { wordCount: true, isPublished: true } } },
    }),
    prisma.readingHistory.findMany({
      where: { userId },
      include: {
        story: {
          select: {
            id: true,
            status: true,
            classification: true,
            chapters: { select: { chapterNumber: true } },
          },
        },
      },
    }),
    prisma.sparksWallet.findUnique({
      where: { userId },
      include: {
        transactions: {
          where: { status: "COMPLETED" },
        },
      },
    }),
    prisma.platformMembership.findUnique({ where: { userId } }),
    prisma.comment.count({ where: { userId, isRemoved: false } }),
    prisma.authorFollow.count({ where: { authorId: userId } }),
    prisma.userBadge.findMany({ where: { userId } }),
  ]);

  if (!user) return { progressMap: {} as Record<string, number>, awardedIds: [] as string[] };

  // Creator stats
  const storiesWithChapterCount = publishedStories.filter((s) => s.chapters.length > 0).length;
  const cumulativePublishedWords = publishedStories.reduce(
    (acc, s) => acc + s.chapters.reduce((cAcc, ch) => cAcc + (ch.wordCount || 0), 0),
    0
  );
  const completed20kBooks = publishedStories.filter(
    (s) =>
      s.status === "COMPLETED" &&
      s.chapters.reduce((cAcc, ch) => cAcc + (ch.wordCount || 0), 0) >= 20000
  ).length;
  const totalReads = publishedStories.reduce((acc, s) => acc + (s.viewCount || 0), 0);

  // Reader stats
  const chaptersReadTotal = readingHistory.reduce(
    (acc, h) => acc + Math.max(0, h.lastChapterNumber || 0),
    0
  );
  const completedBooksRead = readingHistory.filter((h) => {
    const totalCh = h.story?.chapters?.length || 0;
    return h.story?.status === "COMPLETED" && totalCh > 0 && h.lastChapterNumber >= totalCh;
  }).length;
  const distinctStoriesRead = readingHistory.filter((h) => h.lastChapterNumber > 0).length;

  // Sparks & Support stats
  const purchaseTxs = (wallet?.transactions || []).filter((t) => t.type === "PURCHASE");
  const totalPurchaseSparks = purchaseTxs.reduce((acc, t) => acc + Math.max(0, t.amount || 0), 0);
  const approxPurchaseUsd = Number((totalPurchaseSparks * 0.01).toFixed(2));
  const hasPaidMembership = Boolean(membership && membership.status === "ACTIVE");
  const distinctCreatorsSupported = new Set(
    (wallet?.transactions || [])
      .filter((t) => t.type === "TIP_AUTHOR" && t.amount < 0 && t.referenceId)
      .map((t) => t.referenceId)
  ).size;

  const accountAgeDays = Math.max(
    0,
    Math.floor((Date.now() - user.createdAt.getTime()) / (1000 * 60 * 60 * 24))
  );

  const progressMap: Record<string, number> = {
    badge_01_creator: storiesWithChapterCount,
    badge_02_reader: completedBooksRead,
    badge_03_first_spark: purchaseTxs.length,
    badge_04_loyalist: Math.min(24, Math.floor(chaptersReadTotal / 2)),
    badge_05_scholar: completedBooksRead,
    badge_06_wordsmith: cumulativePublishedWords,
    badge_07_benefactor: approxPurchaseUsd,
    badge_08_veteran: accountAgeDays,
    badge_09_master_forge: cumulativePublishedWords,
    badge_10_grand_patron: approxPurchaseUsd,
    badge_11_bookworm: chaptersReadTotal,
    badge_12_adventurer: distinctStoriesRead,
    badge_13_bibliophile: completedBooksRead,
    badge_14_story_seeker: chaptersReadTotal,
    badge_15_eternal_reader: completedBooksRead,
    badge_16_storyteller: completed20kBooks,
    badge_17_rising_star: totalReads,
    badge_18_architect: completed20kBooks,
    badge_19_literary_titan: totalReads,
    badge_20_immortal_scribe: cumulativePublishedWords,
    badge_21_supporter: hasPaidMembership ? 1 : 0,
    badge_22_guardian: distinctCreatorsSupported,
    badge_23_forge_keeper: hasPaidMembership ? 1 : 0,
    badge_24_magnate: approxPurchaseUsd,
    badge_25_eternal_patron: approxPurchaseUsd,
    badge_26_pioneer: 1, // Registered during launch window
    badge_27_critic: commentsCount,
    badge_28_influencer: followersCount,
    badge_29_devoted: Math.min(500, Math.floor(chaptersReadTotal / 2)),
    badge_30_eternal_flame: accountAgeDays,
  };

  const existingSet = new Set(existingBadges.map((b) => b.badgeId));
  const newlyAwarded: string[] = [];

  for (const badge of ACHIEVEMENT_BADGES) {
    if (existingSet.has(badge.id)) continue;
    const val = progressMap[badge.id] ?? 0;
    if (val >= badge.threshold) {
      try {
        await prisma.userBadge.create({
          data: {
            userId,
            badgeId: badge.id,
            awardedBy: "SYSTEM",
          },
        });
        newlyAwarded.push(badge.id);

        await prisma.notification
          .create({
            data: {
              userId,
              type: "SYSTEM",
              title: `🏆 Achievement Unlocked: ${badge.name}!`,
              message: `You earned the ${badge.rarity} badge "${badge.name}" — ${badge.requirement}`,
              actionTaken: `${badge.name} (${badge.rarity} Badge)`,
              isAppealable: false,
            },
          })
          .catch(() => {});
      } catch {}
    }
  }

  return { progressMap, awardedIds: newlyAwarded };
}

export async function GET(req: NextRequest) {
  try {
    await ensureBadgeTables();
    const { searchParams } = new URL(req.url);
    const username = searchParams.get("username");

    if (username) {
      const target = await prisma.user.findUnique({
        where: { username },
        include: {
          profile: true,
          badges: { orderBy: { earnedAt: "asc" } },
        },
      });
      if (!target) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }
      const earnedMap = new Map(target.badges.map((b) => [b.badgeId, b.earnedAt.toISOString()]));
      const showcasedIds = target.profile?.showcasedBadgeIds || [];
      return NextResponse.json({
        success: true,
        showcasedBadgeIds: showcasedIds,
        earnedBadges: ACHIEVEMENT_BADGES.filter((b) => earnedMap.has(b.id)).map((b) => ({
          ...b,
          earnedAt: earnedMap.get(b.id),
        })),
      });
    }

    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    const { progressMap } = await evaluateUserMetricsAndAward(dbUser.id);
    const [earnedRows, profile] = await Promise.all([
      prisma.userBadge.findMany({
        where: { userId: dbUser.id },
        orderBy: { earnedAt: "desc" },
      }),
      prisma.profile.findUnique({ where: { userId: dbUser.id } }),
    ]);

    const earnedMap = new Map(earnedRows.map((b) => [b.badgeId, b]));
    const showcasedBadgeIds = profile?.showcasedBadgeIds || [];

    return NextResponse.json({
      success: true,
      earnedCount: earnedRows.length,
      totalCount: ACHIEVEMENT_BADGES.length,
      showcasedBadgeIds,
      badges: ACHIEVEMENT_BADGES.map((b) => {
        const record = earnedMap.get(b.id);
        return {
          ...b,
          earned: Boolean(record),
          earnedAt: record ? record.earnedAt.toISOString() : null,
          awardedBy: record?.awardedBy || null,
          progress: Math.min(b.threshold, progressMap[b.id] ?? 0),
          isShowcased: showcasedBadgeIds.includes(b.id),
        };
      }),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load achievement badges." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureBadgeTables();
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

    if (action === "SET_SHOWCASE") {
      const requested: string[] = Array.isArray(body.badgeIds)
        ? body.badgeIds.map((x: any) => String(x)).slice(0, 3)
        : [];
      const earned = await prisma.userBadge.findMany({
        where: { userId: dbUser.id, badgeId: { in: requested } },
      });
      const validIds = earned.map((e) => e.badgeId).slice(0, 3);

      await prisma.profile.upsert({
        where: { userId: dbUser.id },
        create: {
          userId: dbUser.id,
          displayName: dbUser.username,
          showcasedBadgeIds: validIds,
        },
        update: { showcasedBadgeIds: validIds },
      });

      return NextResponse.json({
        success: true,
        showcasedBadgeIds: validIds,
        message: `Updated showcased badges (${validIds.length}/3).`,
      });
    }

    if (action === "ADMIN_GRANT" || action === "ADMIN_REVOKE") {
      if (dbUser.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Only Super Admins can manually grant or revoke badges." },
          { status: 403 }
        );
      }

      const targetUserId = String(body.targetUserId || "").trim();
      const badgeId = String(body.badgeId || "").trim();
      const badgeDef = ACHIEVEMENT_BADGES.find((b) => b.id === badgeId);
      if (!targetUserId || !badgeDef) {
        return NextResponse.json({ success: false, message: "Invalid user or badge." }, { status: 400 });
      }

      if (action === "ADMIN_GRANT") {
        await prisma.userBadge.upsert({
          where: { userId_badgeId: { userId: targetUserId, badgeId } },
          create: { userId: targetUserId, badgeId, awardedBy: "SUPER_ADMIN" },
          update: { awardedBy: "SUPER_ADMIN" },
        });
      } else {
        await prisma.userBadge.deleteMany({
          where: { userId: targetUserId, badgeId },
        });
      }

      await recordAuditLog({
        moderatorId: dbUser.id,
        moderatorName: dbUser.username,
        moderatorEmail: dbUser.email,
        actionType: "USER_ROLE_CHANGE",
        targetType: "USER_BADGE",
        targetId: targetUserId,
        targetTitle: badgeDef.name,
        details: `${action === "ADMIN_GRANT" ? "Granted" : "Revoked"} badge "${badgeDef.name}" for user ${targetUserId}.`,
        reason: "Super Admin badge administration",
      });

      return NextResponse.json({
        success: true,
        message: `${action === "ADMIN_GRANT" ? "Granted" : "Revoked"} "${badgeDef.name}".`,
      });
    }

    return NextResponse.json({ success: false, message: "Unknown badge action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Badge action failed." },
      { status: 500 }
    );
  }
}
