import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";

const VALID_READING_STATUSES = [
  "READING",
  "PLAN_TO_READ",
  "ON_HOLD",
  "COMPLETED",
  "DROPPED",
] as const;

type ReadingStatusType = (typeof VALID_READING_STATUSES)[number];

async function getMembershipAccess(userId: string) {
  const membership = await prisma.platformMembership.findUnique({
    where: { userId },
  });
  const isPaidMember = Boolean(
    membership &&
      membership.status === "ACTIVE" &&
      ["READER", "SUPPORTER", "FORGE_PLUS", "FORGE_ELITE"].includes(membership.tier)
  );
  return {
    isPaidMember,
    tier: membership?.tier || "FREE",
    status: membership?.status || "INACTIVE",
  };
}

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

    const [access, bookmarks, collections, historyRows] = await Promise.all([
      getMembershipAccess(dbUser.id),
      prisma.bookmark.findMany({
        where: { userId: dbUser.id },
        include: {
          story: {
            include: {
              author: { include: { profile: true } },
              chapters: { orderBy: { chapterNumber: "asc" } },
              genres: { include: { genre: true } },
              fandoms: { include: { fandom: true } },
            },
          },
        },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      }),
      prisma.libraryCollection.findMany({
        where: { userId: dbUser.id },
        include: { items: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      prisma.readingHistory.findMany({
        where: { userId: dbUser.id },
      }),
    ]);

    const historyByStoryId = new Map(historyRows.map((h) => [h.storyId, h]));
    const collectionMapByStoryId = new Map<string, string[]>();
    for (const col of collections) {
      for (const item of col.items) {
        const list = collectionMapByStoryId.get(item.storyId) || [];
        list.push(col.id);
        collectionMapByStoryId.set(item.storyId, list);
      }
    }

    const now = new Date();
    const entries = bookmarks.map((b) => {
      const s = b.story;
      const publishedChapters = (s.chapters || []).filter(
        (ch: any) =>
          ch.chapterNumber === 1 ||
          ch.isPublished ||
          ch.isFastPass ||
          (ch.scheduledPublishAt && new Date(ch.scheduledPublishAt) <= now)
      );
      const publishedCount = publishedChapters.length || s.chapters?.length || 0;
      const hist = historyByStoryId.get(s.id);
      const lastChapterNumber = hist?.lastChapterNumber ?? 0;
      const unreadCount = Math.max(0, publishedCount - lastChapterNumber);

      const genreNames =
        s.genres && s.genres.length > 0
          ? s.genres.map((g: any) => g.genre.name)
          : [s.classification === "FANFICTION" ? "Fanfiction" : "Original"];
      const fandomNames =
        s.fandoms && s.fandoms.length > 0
          ? s.fandoms.map((f: any) => f.fandom.name)
          : [];

      const latestChapterDate =
        publishedChapters.length > 0
          ? publishedChapters[publishedChapters.length - 1].publishedAt || s.updatedAt
          : s.updatedAt;

      return {
        bookmarkId: b.id,
        storyId: s.id,
        slug: s.slug,
        title: s.title,
        synopsis: s.synopsis,
        coverImageUrl: s.coverImageUrl || "",
        classification: s.classification,
        rating: s.rating,
        storyStatus: s.status,
        authorName: s.author?.profile?.displayName || s.author?.username || "FicForge Author",
        authorUsername: s.author?.username || "author",
        genres: genreNames,
        fandoms: fandomNames,
        totalChapters: publishedCount,
        totalWords: (s.chapters || []).reduce((acc: number, c: any) => acc + (c.wordCount || 0), 0),
        readingStatus: b.readingStatus as ReadingStatusType,
        isPinned: b.isPinned,
        collectionIds: collectionMapByStoryId.get(s.id) || [],
        lastChapterNumber,
        lastReadAt: hist?.lastReadAt ? hist.lastReadAt.toISOString() : null,
        unreadCount,
        latestUpdateAt: latestChapterDate ? new Date(latestChapterDate).toISOString() : s.updatedAt.toISOString(),
        bookmarkedAt: b.createdAt.toISOString(),
      };
    });

    return NextResponse.json(
      {
        success: true,
        canEditEnhanced: access.isPaidMember,
        membershipTier: access.tier,
        membershipStatus: access.status,
        collections: collections.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
          sortOrder: c.sortOrder,
          storyIds: c.items.map((i) => i.storyId),
          storyCount: c.items.length,
        })),
        entries,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load enhanced library." },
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

    // Free action: record reading progress (used for unread chapter counts)
    if (action === "RECORD_PROGRESS") {
      const storySlug = String(body.storySlug || "").trim();
      const chapterNumber = Math.max(0, Math.floor(Number(body.chapterNumber || 0)));
      const chapterSlug = String(body.chapterSlug || "").trim();

      if (!storySlug || chapterNumber <= 0) {
        return NextResponse.json({ success: false, message: "Invalid progress payload." }, { status: 400 });
      }

      const story = await prisma.story.findUnique({
        where: { slug: storySlug },
        include: { chapters: { where: { slug: chapterSlug }, take: 1 } },
      });
      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      const existing = await prisma.readingHistory.findUnique({
        where: { userId_storyId: { userId: dbUser.id, storyId: story.id } },
      });
      const nextChapterNumber = Math.max(existing?.lastChapterNumber ?? 0, chapterNumber);
      const chapterId = story.chapters[0]?.id || existing?.lastChapterId || null;

      await prisma.readingHistory.upsert({
        where: { userId_storyId: { userId: dbUser.id, storyId: story.id } },
        create: {
          userId: dbUser.id,
          storyId: story.id,
          lastChapterId: chapterId,
          lastChapterNumber: nextChapterNumber,
          lastReadAt: new Date(),
        },
        update: {
          lastChapterId: chapterId,
          lastChapterNumber: nextChapterNumber,
          lastReadAt: new Date(),
        },
      });

      return NextResponse.json({ success: true, lastChapterNumber: nextChapterNumber });
    }

    // All Paid-Tier Library mutations require an active Paid Membership
    const access = await getMembershipAccess(dbUser.id);
    if (!access.isPaidMember) {
      return NextResponse.json(
        {
          success: false,
          readOnlyPreserved: true,
          message:
            "Enhanced Library folders, statuses, and bulk tools require an active Paid Membership. Your existing organization is safely preserved in read-only mode.",
        },
        { status: 403 }
      );
    }

    if (action === "CREATE_COLLECTION") {
      const name = String(body.name || "").trim().slice(0, 48);
      const color = String(body.color || "indigo").trim();
      if (!name) {
        return NextResponse.json({ success: false, message: "Collection name is required." }, { status: 400 });
      }
      const existing = await prisma.libraryCollection.findFirst({
        where: { userId: dbUser.id, name: { equals: name, mode: "insensitive" } },
      });
      if (existing) {
        return NextResponse.json({ success: false, message: "A folder with this name already exists." }, { status: 409 });
      }
      const count = await prisma.libraryCollection.count({ where: { userId: dbUser.id } });
      const created = await prisma.libraryCollection.create({
        data: { userId: dbUser.id, name, color, sortOrder: count },
      });
      return NextResponse.json({ success: true, collection: created });
    }

    if (action === "RENAME_COLLECTION") {
      const collectionId = String(body.collectionId || "").trim();
      const name = String(body.name || "").trim().slice(0, 48);
      if (!collectionId || !name) {
        return NextResponse.json({ success: false, message: "Collection ID and name are required." }, { status: 400 });
      }
      const col = await prisma.libraryCollection.findFirst({
        where: { id: collectionId, userId: dbUser.id },
      });
      if (!col) {
        return NextResponse.json({ success: false, message: "Folder not found." }, { status: 404 });
      }
      const updated = await prisma.libraryCollection.update({
        where: { id: col.id },
        data: { name },
      });
      return NextResponse.json({ success: true, collection: updated });
    }

    if (action === "DELETE_COLLECTION") {
      const collectionId = String(body.collectionId || "").trim();
      await prisma.libraryCollection.deleteMany({
        where: { id: collectionId, userId: dbUser.id },
      });
      return NextResponse.json({ success: true });
    }

    if (action === "SET_STORY_STATUS") {
      const storyId = String(body.storyId || "").trim();
      const readingStatus = String(body.readingStatus || "").toUpperCase() as ReadingStatusType;
      if (!storyId || !VALID_READING_STATUSES.includes(readingStatus)) {
        return NextResponse.json({ success: false, message: "Invalid story or reading status." }, { status: 400 });
      }
      await prisma.bookmark.updateMany({
        where: { userId: dbUser.id, storyId },
        data: { readingStatus },
      });
      return NextResponse.json({ success: true, readingStatus });
    }

    if (action === "TOGGLE_PIN") {
      const storyId = String(body.storyId || "").trim();
      const bookmark = await prisma.bookmark.findUnique({
        where: { userId_storyId: { userId: dbUser.id, storyId } },
      });
      if (!bookmark) {
        return NextResponse.json({ success: false, message: "Bookmark not found." }, { status: 404 });
      }
      const updated = await prisma.bookmark.update({
        where: { id: bookmark.id },
        data: { isPinned: !bookmark.isPinned },
      });
      return NextResponse.json({ success: true, isPinned: updated.isPinned });
    }

    if (action === "TOGGLE_STORY_COLLECTION") {
      const storyId = String(body.storyId || "").trim();
      const collectionId = String(body.collectionId || "").trim();
      const col = await prisma.libraryCollection.findFirst({
        where: { id: collectionId, userId: dbUser.id },
      });
      if (!col) {
        return NextResponse.json({ success: false, message: "Folder not found." }, { status: 404 });
      }
      const existing = await prisma.libraryCollectionItem.findUnique({
        where: { collectionId_storyId: { collectionId, storyId } },
      });
      if (existing) {
        await prisma.libraryCollectionItem.delete({ where: { id: existing.id } });
        return NextResponse.json({ success: true, assigned: false });
      }
      await prisma.libraryCollectionItem.create({
        data: { collectionId, storyId },
      });
      return NextResponse.json({ success: true, assigned: true });
    }

    if (action === "BULK_ACTION") {
      const storyIds: string[] = Array.isArray(body.storyIds)
        ? body.storyIds.map((x: any) => String(x)).filter(Boolean)
        : [];
      const bulkType = String(body.bulkType || "").toUpperCase();

      if (storyIds.length === 0) {
        return NextResponse.json({ success: false, message: "Select at least one story." }, { status: 400 });
      }

      if (bulkType === "SET_STATUS") {
        const readingStatus = String(body.readingStatus || "").toUpperCase() as ReadingStatusType;
        if (!VALID_READING_STATUSES.includes(readingStatus)) {
          return NextResponse.json({ success: false, message: "Invalid reading status." }, { status: 400 });
        }
        await prisma.bookmark.updateMany({
          where: { userId: dbUser.id, storyId: { in: storyIds } },
          data: { readingStatus },
        });
        return NextResponse.json({ success: true, updatedCount: storyIds.length });
      }

      if (bulkType === "ADD_TO_COLLECTION") {
        const collectionId = String(body.collectionId || "").trim();
        const col = await prisma.libraryCollection.findFirst({
          where: { id: collectionId, userId: dbUser.id },
        });
        if (!col) {
          return NextResponse.json({ success: false, message: "Folder not found." }, { status: 404 });
        }
        await prisma.libraryCollectionItem.createMany({
          data: storyIds.map((storyId) => ({ collectionId, storyId })),
          skipDuplicates: true,
        });
        return NextResponse.json({ success: true, updatedCount: storyIds.length });
      }

      if (bulkType === "REMOVE_BOOKMARKS") {
        await prisma.$transaction([
          prisma.libraryCollectionItem.deleteMany({
            where: {
              storyId: { in: storyIds },
              collection: { userId: dbUser.id },
            },
          }),
          prisma.bookmark.deleteMany({
            where: { userId: dbUser.id, storyId: { in: storyIds } },
          }),
        ]);
        return NextResponse.json({ success: true, removedCount: storyIds.length });
      }
    }

    return NextResponse.json({ success: false, message: "Unknown library action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Enhanced library action failed." },
      { status: 500 }
    );
  }
}
