import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";
import {
  CREATOR_SPLIT_RATIO,
  MIN_FAST_PASS_SPARKS,
  SPARK_USD_RATE,
  isValidChapterPrice,
} from "@/lib/commerce";

async function getCreatorTierAccess(userId: string) {
  const membership = await prisma.platformMembership.findUnique({
    where: { userId },
  });
  const active = Boolean(membership && membership.status === "ACTIVE");
  const tier = active ? membership!.tier : "FREE";
  const isElite = active && tier === "FORGE_ELITE";
  const isPlusOrElite = active && (tier === "FORGE_PLUS" || tier === "FORGE_ELITE");
  return { tier, isPlusOrElite, isElite };
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    const access = await getCreatorTierAccess(dbUser.id);
    const { searchParams } = new URL(req.url);
    const mode = String(searchParams.get("mode") || "overview").toLowerCase();

    if (mode === "revisions") {
      if (!access.isPlusOrElite) {
        return NextResponse.json(
          { success: false, message: "Chapter draft revision history requires Forge Plus or Forge Elite." },
          { status: 403 }
        );
      }
      const storySlug = String(searchParams.get("storySlug") || "").trim();
      const chapterSlug = String(searchParams.get("chapterSlug") || "").trim();
      const chapter = await prisma.chapter.findFirst({
        where: {
          slug: chapterSlug,
          story: { slug: storySlug, authorId: dbUser.id },
        },
      });
      if (!chapter) {
        return NextResponse.json({ success: true, revisions: [] });
      }
      const revisions = await prisma.chapterRevision.findMany({
        where: { chapterId: chapter.id },
        orderBy: { versionNumber: "desc" },
        take: 25,
      });
      return NextResponse.json({
        success: true,
        revisions: revisions.map((r) => ({
          id: r.id,
          versionNumber: r.versionNumber,
          title: r.title,
          content: r.content,
          topAuthorNote: r.topAuthorNote,
          bottomAuthorNote: r.bottomAuthorNote,
          wordCount: r.wordCount,
          summaryNote: r.summaryNote,
          createdAt: r.createdAt.toISOString(),
        })),
      });
    }

    if (mode === "backup") {
      if (!access.isElite) {
        return NextResponse.json(
          { success: false, message: "Full manuscript backup & recovery requires Forge Elite." },
          { status: 403 }
        );
      }
      const stories = await prisma.story.findMany({
        where: { authorId: dbUser.id },
        include: {
          chapters: { orderBy: { chapterNumber: "asc" } },
        },
        orderBy: { updatedAt: "desc" },
      });
      return NextResponse.json({
        success: true,
        exportedAt: new Date().toISOString(),
        authorUsername: dbUser.username,
        storyCount: stories.length,
        stories: stories.map((s) => ({
          slug: s.slug,
          title: s.title,
          synopsis: s.synopsis,
          classification: s.classification,
          rating: s.rating,
          status: s.status,
          monetizationMode: s.monetizationMode,
          chapterPriceSparks: s.chapterPriceSparks,
          chapters: s.chapters.map((ch) => ({
            chapterNumber: ch.chapterNumber,
            slug: ch.slug,
            title: ch.title,
            content: ch.content,
            topAuthorNote: ch.topAuthorNote,
            bottomAuthorNote: ch.bottomAuthorNote,
            wordCount: ch.wordCount,
            isPublished: ch.isPublished,
            isFastPass: ch.isFastPass,
            fastPassPriceSparks: ch.fastPassPriceSparks,
            scheduledPublishAt: ch.scheduledPublishAt?.toISOString() || null,
            fastPassUnlockAt: ch.fastPassUnlockAt?.toISOString() || null,
          })),
        })),
      });
    }

    // Default: overview (Advanced Analytics + Retention + Collaborators)
    const stories = await prisma.story.findMany({
      where: { authorId: dbUser.id },
      include: {
        chapters: {
          orderBy: { chapterNumber: "asc" },
          include: {
            unlocks: true,
            _count: { select: { comments: true, revisions: true } },
          },
        },
        readingHistory: true,
        collaborators: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const formattedStories = stories.map((s) => {
      const totalWords = s.chapters.reduce((acc, ch) => acc + (ch.wordCount || 0), 0);
      const totalUnlocks = s.chapters.reduce((acc, ch) => acc + ch.unlocks.length, 0);
      const totalUnlockUsd = s.chapters.reduce(
        (acc, ch) =>
          acc +
          ch.unlocks.reduce(
            (uAcc, u) =>
              uAcc +
              (u.creatorUsd !== null && u.creatorUsd !== undefined
                ? Number(u.creatorUsd)
                : Number(((ch.fastPassPriceSparks || 50) * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(3))),
            0
          ),
        0
      );

      // Reader retention funnel across chapters (Forge Elite) — deduplicated per unique reader
      const readerProgressMap = new Map<string, number>();
      for (const h of s.readingHistory) {
        if (h.lastChapterNumber > 0) {
          const prev = readerProgressMap.get(h.userId) ?? 0;
          if (h.lastChapterNumber > prev) {
            readerProgressMap.set(h.userId, h.lastChapterNumber);
          }
        }
      }
      const uniqueReaderChapters = Array.from(readerProgressMap.values());
      const totalReaders = uniqueReaderChapters.length;
      const retentionFunnel = access.isElite
        ? s.chapters.map((ch) => {
            const reachedCount = uniqueReaderChapters.filter(
              (lastCh) => lastCh >= ch.chapterNumber
            ).length;
            const retentionPct =
              totalReaders > 0
                ? Math.min(100, Math.max(0, Math.round((reachedCount / totalReaders) * 100)))
                : 0;
            return {
              chapterId: ch.id,
              chapterNumber: ch.chapterNumber,
              slug: ch.slug,
              title: ch.title,
              wordCount: ch.wordCount,
              isPublished: ch.isPublished,
              isFastPass: ch.isFastPass,
              fastPassPriceSparks: ch.fastPassPriceSparks,
              scheduledPublishAt: ch.scheduledPublishAt?.toISOString() || null,
              unlockCount: ch.unlocks.length,
              commentCount: ch._count.comments,
              revisionCount: ch._count.revisions,
              reachedReaders: reachedCount,
              retentionPct,
            };
          })
        : s.chapters.map((ch) => ({
            chapterId: ch.id,
            chapterNumber: ch.chapterNumber,
            slug: ch.slug,
            title: ch.title,
            wordCount: ch.wordCount,
            isPublished: ch.isPublished,
            isFastPass: ch.isFastPass,
            fastPassPriceSparks: ch.fastPassPriceSparks,
            scheduledPublishAt: ch.scheduledPublishAt?.toISOString() || null,
            unlockCount: ch.unlocks.length,
            commentCount: ch._count.comments,
            revisionCount: ch._count.revisions,
            reachedReaders: 0,
            retentionPct: 0,
          }));

      const lastChNum = s.chapters.length > 0 ? s.chapters[s.chapters.length - 1].chapterNumber : 0;
      const completedReaders =
        lastChNum > 0
          ? uniqueReaderChapters.filter((lastCh) => lastCh >= lastChNum).length
          : 0;
      const completionRate =
        totalReaders > 0
          ? Math.min(100, Math.max(0, Math.round((completedReaders / totalReaders) * 100)))
          : 0;

      return {
        id: s.id,
        slug: s.slug,
        title: s.title,
        classification: s.classification,
        rating: s.rating,
        status: s.status,
        monetizationMode: s.monetizationMode,
        chapterPriceSparks: s.chapterPriceSparks,
        views: s.viewCount,
        bookmarks: s.bookmarkCount,
        likes: s.likeCount,
        totalWords,
        chapterCount: s.chapters.length,
        totalUnlocks,
        totalUnlockUsd: Number(totalUnlockUsd.toFixed(3)),
        trackedReaders: totalReaders,
        completionRate,
        updatedAt: s.updatedAt.toISOString(),
        chapters: retentionFunnel,
        collaborators: access.isElite
          ? s.collaborators.map((c) => ({
              id: c.id,
              email: c.collaboratorEmail,
              role: c.role,
              canEditChapters: c.canEditChapters,
              canPublish: c.canPublish,
              status: c.status,
              createdAt: c.createdAt.toISOString(),
            }))
          : [],
      };
    });

    return NextResponse.json(
      {
        success: true,
        tier: access.tier,
        isPlusOrElite: access.isPlusOrElite,
        isElite: access.isElite,
        stories: formattedStories,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load creator tools." },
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

    const access = await getCreatorTierAccess(dbUser.id);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").toUpperCase();

    // 1. Forge Plus & Elite: Save or Restore Chapter Draft Revision
    if (action === "SAVE_REVISION") {
      if (!access.isPlusOrElite) {
        return NextResponse.json(
          { success: false, message: "Chapter revision snapshots require Forge Plus or Forge Elite." },
          { status: 403 }
        );
      }

      const storySlug = String(body.storySlug || "").trim();
      const chapterSlug = String(body.chapterSlug || "").trim();
      const summaryNote = String(body.summaryNote || "Manual snapshot").trim().slice(0, 120);

      const chapter = await prisma.chapter.findFirst({
        where: { slug: chapterSlug, story: { slug: storySlug, authorId: dbUser.id } },
      });
      if (!chapter) {
        return NextResponse.json({ success: false, message: "Chapter not found." }, { status: 404 });
      }

      const latest = await prisma.chapterRevision.findFirst({
        where: { chapterId: chapter.id },
        orderBy: { versionNumber: "desc" },
      });
      const nextVersion = (latest?.versionNumber ?? 0) + 1;

      const rev = await prisma.chapterRevision.create({
        data: {
          chapterId: chapter.id,
          authorId: dbUser.id,
          versionNumber: nextVersion,
          title: String(body.title || chapter.title),
          content: String(body.content || chapter.content),
          topAuthorNote: body.topAuthorNote ?? chapter.topAuthorNote,
          bottomAuthorNote: body.bottomAuthorNote ?? chapter.bottomAuthorNote,
          wordCount: Number(body.wordCount ?? chapter.wordCount),
          summaryNote,
        },
      });

      return NextResponse.json({ success: true, revision: rev });
    }

    if (action === "RESTORE_REVISION") {
      if (!access.isPlusOrElite) {
        return NextResponse.json(
          { success: false, message: "Restoring chapter revisions requires Forge Plus or Forge Elite." },
          { status: 403 }
        );
      }

      const revisionId = String(body.revisionId || "").trim();
      const rev = await prisma.chapterRevision.findUnique({
        where: { id: revisionId },
        include: { chapter: { include: { story: true } } },
      });
      if (!rev || rev.chapter.story.authorId !== dbUser.id) {
        return NextResponse.json({ success: false, message: "Revision not found." }, { status: 404 });
      }

      // Snapshot current version before restoring
      const latest = await prisma.chapterRevision.findFirst({
        where: { chapterId: rev.chapterId },
        orderBy: { versionNumber: "desc" },
      });
      await prisma.chapterRevision.create({
        data: {
          chapterId: rev.chapterId,
          authorId: dbUser.id,
          versionNumber: (latest?.versionNumber ?? 0) + 1,
          title: rev.chapter.title,
          content: rev.chapter.content,
          topAuthorNote: rev.chapter.topAuthorNote,
          bottomAuthorNote: rev.chapter.bottomAuthorNote,
          wordCount: rev.chapter.wordCount,
          summaryNote: `Auto-backup before restoring v${rev.versionNumber}`,
        },
      });

      const updatedChapter = await prisma.chapter.update({
        where: { id: rev.chapterId },
        data: {
          title: rev.title,
          content: rev.content,
          topAuthorNote: rev.topAuthorNote,
          bottomAuthorNote: rev.bottomAuthorNote,
          wordCount: rev.wordCount,
        },
      });

      return NextResponse.json({
        success: true,
        chapter: updatedChapter,
        message: `Restored Chapter to Revision v${rev.versionNumber}.`,
      });
    }

    // 2. Forge Elite Only: Mass Chapter Editing & Scheduling
    if (action === "MASS_UPDATE_CHAPTERS") {
      if (!access.isElite) {
        return NextResponse.json(
          { success: false, message: "Mass chapter editing & scheduling requires Forge Elite." },
          { status: 403 }
        );
      }

      const storyId = String(body.storyId || "").trim();
      const chapterIds: string[] = Array.isArray(body.chapterIds)
        ? body.chapterIds.map((x: any) => String(x)).filter(Boolean)
        : [];
      const operation = String(body.operation || "").toUpperCase();

      const story = await prisma.story.findFirst({
        where: { id: storyId, authorId: dbUser.id },
      });
      if (!story || chapterIds.length === 0) {
        return NextResponse.json(
          { success: false, message: "Story or chapters not found." },
          { status: 404 }
        );
      }

      if (operation === "SET_FAST_PASS_PRICE") {
        const price = Number(body.fastPassPriceSparks || 0);
        if (!isValidChapterPrice(price)) {
          return NextResponse.json(
            {
              success: false,
              message: `Price must be at least ${MIN_FAST_PASS_SPARKS} Sparks in increments of 5.`,
            },
            { status: 400 }
          );
        }
        await prisma.chapter.updateMany({
          where: { id: { in: chapterIds }, storyId: story.id, chapterNumber: { gt: 1 } },
          data: { isFastPass: true, fastPassPriceSparks: price },
        });
        return NextResponse.json({
          success: true,
          message: `Updated Fast Pass price to ${price} Sparks for selected chapters.`,
        });
      }

      if (operation === "PUBLISH_NOW") {
        await prisma.chapter.updateMany({
          where: { id: { in: chapterIds }, storyId: story.id },
          data: { isPublished: true, isFastPass: false, scheduledPublishAt: null, publishedAt: new Date() },
        });
        return NextResponse.json({
          success: true,
          message: `Published ${chapterIds.length} chapter(s) immediately.`,
        });
      }

      if (operation === "SCHEDULE_RELEASE") {
        const startDateStr = String(body.startDate || "").trim();
        const intervalDays = Math.max(1, Math.min(30, Number(body.intervalDays || 3)));
        const baseDate = new Date(startDateStr);
        if (Number.isNaN(baseDate.getTime())) {
          return NextResponse.json({ success: false, message: "Invalid start date." }, { status: 400 });
        }

        const chapters = await prisma.chapter.findMany({
          where: { id: { in: chapterIds }, storyId: story.id, chapterNumber: { gt: 1 } },
          orderBy: { chapterNumber: "asc" },
        });

        for (let idx = 0; idx < chapters.length; idx++) {
          const releaseDate = new Date(baseDate.getTime() + idx * intervalDays * 24 * 60 * 60 * 1000);
          await prisma.chapter.update({
            where: { id: chapters[idx].id },
            data: {
              isPublished: false,
              scheduledPublishAt: releaseDate,
              fastPassUnlockAt: releaseDate,
            },
          });
        }
        return NextResponse.json({
          success: true,
          message: `Scheduled ${chapters.length} chapter(s) every ${intervalDays} day(s).`,
        });
      }
    }

    // 3. Forge Elite Only: Collaborative Writing Tools
    if (action === "INVITE_COLLABORATOR") {
      if (!access.isElite) {
        return NextResponse.json(
          { success: false, message: "Collaborative writing tools require Forge Elite." },
          { status: 403 }
        );
      }

      const storyId = String(body.storyId || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const role = String(body.role || "EDITOR").toUpperCase();
      const canEditChapters = Boolean(body.canEditChapters ?? true);
      const canPublish = Boolean(body.canPublish ?? false);

      if (!storyId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ success: false, message: "Valid story and email required." }, { status: 400 });
      }

      const story = await prisma.story.findFirst({
        where: { id: storyId, authorId: dbUser.id },
      });
      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      const existingUser = await prisma.user.findUnique({ where: { email } });
      const collab = await prisma.storyCollaborator.upsert({
        where: { storyId_collaboratorEmail: { storyId: story.id, collaboratorEmail: email } },
        create: {
          storyId: story.id,
          ownerId: dbUser.id,
          collaboratorEmail: email,
          collaboratorId: existingUser?.id || null,
          role,
          canEditChapters,
          canPublish,
          status: existingUser ? "ACTIVE" : "PENDING",
        },
        update: {
          role,
          canEditChapters,
          canPublish,
          status: existingUser ? "ACTIVE" : "PENDING",
        },
      });

      if (existingUser) {
        await prisma.notification
          .create({
            data: {
              userId: existingUser.id,
              type: "SYSTEM",
              title: `Collaborator Invite: "${story.title}"`,
              message: `@${dbUser.username} added you as ${role} on "${story.title}".`,
              storyId: story.id,
              storySlug: story.slug,
              storyTitle: story.title,
              actionTaken: `Role: ${role}`,
              isAppealable: false,
            },
          })
          .catch(() => {});
      }

      return NextResponse.json({ success: true, collaborator: collab });
    }

    if (action === "REMOVE_COLLABORATOR") {
      if (!access.isElite) {
        return NextResponse.json(
          { success: false, message: "Collaborative writing tools require Forge Elite." },
          { status: 403 }
        );
      }
      const collaboratorId = String(body.collaboratorId || "").trim();
      await prisma.storyCollaborator.deleteMany({
        where: { id: collaboratorId, ownerId: dbUser.id },
      });
      return NextResponse.json({ success: true });
    }

    // 4. Forge Elite Only: Restore Manuscript Backup
    if (action === "RESTORE_BACKUP") {
      if (!access.isElite) {
        return NextResponse.json(
          { success: false, message: "Manuscript backup & recovery requires Forge Elite." },
          { status: 403 }
        );
      }
      const backupStories = Array.isArray(body.stories) ? body.stories : [];
      let restoredChapters = 0;

      for (const item of backupStories) {
        const story = await prisma.story.findFirst({
          where: { slug: String(item.slug || ""), authorId: dbUser.id },
        });
        if (!story || !Array.isArray(item.chapters)) continue;
        for (const ch of item.chapters) {
          const existingCh = await prisma.chapter.findFirst({
            where: { storyId: story.id, slug: String(ch.slug || "") },
          });
          if (existingCh) {
            await prisma.chapter.update({
              where: { id: existingCh.id },
              data: {
                title: String(ch.title || existingCh.title),
                content: String(ch.content || existingCh.content),
                topAuthorNote: ch.topAuthorNote ?? existingCh.topAuthorNote,
                bottomAuthorNote: ch.bottomAuthorNote ?? existingCh.bottomAuthorNote,
                wordCount: Number(ch.wordCount ?? existingCh.wordCount),
              },
            });
            restoredChapters += 1;
          }
        }
      }

      return NextResponse.json({
        success: true,
        restoredChapters,
        message: `Restored ${restoredChapters} chapter(s) from manuscript archive.`,
      });
    }

    return NextResponse.json({ success: false, message: "Unknown creator tools action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Creator tools action failed." },
      { status: 500 }
    );
  }
}
