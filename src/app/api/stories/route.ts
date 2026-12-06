import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mockStories, StoryData } from "@/data/mockStories";
import { getServerSession } from "@/lib/session";
import { recordAuditLog } from "@/lib/auditLogger";
import { MIN_FAST_PASS_SPARKS } from "@/lib/commerce";

function mapDbChapter(
  ch: any,
  isAuthorOrStaff: boolean = false,
  unlockedChapterIds: Set<string> = new Set()
) {
  const now = new Date();
  const isSched = !ch.isPublished && Boolean(ch.scheduledPublishAt && new Date(ch.scheduledPublishAt) > now);
  const fastPassActive = Boolean(
    ch.isFastPass && (!ch.fastPassUnlockAt || new Date(ch.fastPassUnlockAt) > now)
  );
  const hasUnlocked = unlockedChapterIds.has(ch.id);

  let pubDateFormatted = "Recently";
  if (isSched && ch.scheduledPublishAt) {
    pubDateFormatted = `Scheduled for ${new Date(ch.scheduledPublishAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })}`;
  } else if (ch.publishedAt) {
    pubDateFormatted = new Date(ch.publishedAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  // ZERO-TRUST CONTENT REDACTION:
  // If the chapter is scheduled OR locked by Fast Pass and the requester is NOT the author/staff/unlocker,
  // redact manuscript content on the server (empty array []).
  const isLockedForViewer = (isSched || fastPassActive) && !isAuthorOrStaff && !hasUnlocked;
  const content = isLockedForViewer ? [] : [ch.content];

  const isPermanent = Boolean(ch.isFastPass && !ch.fastPassUnlockAt);

  return {
    number: ch.chapterNumber,
    slug: ch.slug,
    title: ch.title,
    wordCount: ch.wordCount,
    isPublished: ch.isPublished,
    isScheduled: isSched,
    scheduledPublishAt: ch.scheduledPublishAt ? new Date(ch.scheduledPublishAt).toISOString() : undefined,
    publishedAt: pubDateFormatted,
    isFastPass: fastPassActive && !hasUnlocked,
    fastPassPermanent: isPermanent,
    fastPassPriceSparks: fastPassActive ? ch.fastPassPriceSparks || 50 : undefined,
    fastPassUnlockAt: ch.fastPassUnlockAt
      ? `Free on ${new Date(ch.fastPassUnlockAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
      : ch.isFastPass
      ? "Locked forever until paid"
      : undefined,
    topAuthorNote: ch.topAuthorNote || undefined,
    bottomAuthorNote: ch.bottomAuthorNote || undefined,
    content,
  };
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const authorUsername = searchParams.get("authorUsername");

    // Resolve unlocked Fast Pass chapter IDs for the current user
    const unlockedChapterIds = new Set<string>();
    if (session?.id) {
      const unlocks = await prisma.fastPassUnlock.findMany({
        where: { userId: session.id },
        select: { chapterId: true },
      }).catch(() => []);
      unlocks.forEach((u) => unlockedChapterIds.add(u.chapterId));
    }

    if (slug) {
      const s = await prisma.story.findUnique({
        where: { slug },
        include: {
          author: { include: { profile: true } },
          chapters: { orderBy: { chapterNumber: "asc" } },
          tags: { include: { tag: true } },
        },
      });

      if (s) {
        const isAuthorOrStaff = Boolean(
          session &&
          (
            session.username?.toLowerCase() === s.author.username?.toLowerCase() ||
            session.role === "SUPER_ADMIN" ||
            session.role === "ADMIN" ||
            session.role === "MODERATOR"
          )
        );

        const storyData: StoryData = {
          id: s.id,
          title: s.title,
          slug: s.slug,
          synopsis: s.synopsis,
          coverImageUrl: s.coverImageUrl || "",
          classification: s.classification as any,
          genres: s.classification === "FANFICTION" ? ["Sci-Fi", "Adventure"] : ["Fantasy", "Adventure"],
          rating: s.rating as any,
          status: s.status as any,
          author: {
            name: s.author.profile?.displayName || s.author.username || "Valerius Frost",
            username: s.author.username,
            avatarUrl: s.author.profile?.avatarUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            isVerified: s.author.isVerified,
            bio: s.author.profile?.bio || "Author on FicForge.",
          },
          stats: {
            words: s.chapters.reduce((acc, c) => acc + (c.wordCount || 0), 0),
            views: s.viewCount,
            likes: s.likeCount,
            bookmarks: s.bookmarkCount,
            chapterCount: s.chapters.length,
          },
          tags: (s.tags && s.tags.length > 0) ? {
            warnings: s.tags.filter((st: any) => st.tag.type === "WARNING").map((st: any) => st.tag.name),
            pairings: s.tags.filter((st: any) => st.tag.type === "RELATIONSHIP").map((st: any) => st.tag.name),
            characters: s.tags.filter((st: any) => st.tag.type === "CHARACTER").map((st: any) => st.tag.name),
            general: s.tags.filter((st: any) => st.tag.type === "GENERAL").map((st: any) => st.tag.name),
          } : {
            warnings: (s.isExplicit18Plus || s.rating === "EXPLICIT") ? ["Explicit Content"] : [],
            pairings: [],
            characters: [],
            general: ["Serialized", "Popular"],
          },
          updatedAt: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : "Recently",
          chapters: s.chapters.map((ch) => mapDbChapter(ch, isAuthorOrStaff, unlockedChapterIds)),
        };

        return NextResponse.json(
          { story: storyData, source: "postgresql-neon-database" },
          {
            headers: {
              "Cache-Control": "no-store, no-cache, must-revalidate",
            },
          }
        );
      }
    }

    const whereClause: any = {};
    if (authorUsername) {
      whereClause.author = { username: authorUsername };
    }

    const dbStories = await prisma.story.findMany({
      where: whereClause,
      include: {
        author: {
          include: { profile: true },
        },
        chapters: {
          orderBy: { chapterNumber: "asc" },
        },
        tags: {
          include: { tag: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (dbStories) {
      // If authorUsername was provided, even if dbStories is empty, return { stories: storiesMap }
      // Mock stories should ONLY be returned if NO author filter was provided AND database is completely empty
      if (authorUsername || dbStories.length > 0) {
        const storiesMap: Record<string, StoryData> = {};

        for (const s of dbStories) {
          const isAuthorOrStaff = Boolean(
            session &&
            (
              session.username?.toLowerCase() === s.author.username?.toLowerCase() ||
              session.role === "SUPER_ADMIN" ||
              session.role === "ADMIN" ||
              session.role === "MODERATOR"
            )
          );

          storiesMap[s.slug] = {
            id: s.id,
            title: s.title,
            slug: s.slug,
            synopsis: s.synopsis,
            coverImageUrl: s.coverImageUrl || "",
            classification: s.classification as any,
            genres: s.classification === "FANFICTION" ? ["Sci-Fi", "Adventure"] : ["Fantasy", "Adventure"],
            rating: s.rating as any,
            status: s.status as any,
            author: {
              name: s.author.profile?.displayName || s.author.username || "Valerius Frost",
              username: s.author.username,
              avatarUrl: s.author.profile?.avatarUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
              isVerified: s.author.isVerified,
              bio: s.author.profile?.bio || "Author on FicForge.",
            },
            stats: {
              words: s.chapters.reduce((acc, c) => acc + (c.wordCount || 0), 0),
              views: s.viewCount,
              likes: s.likeCount,
              bookmarks: s.bookmarkCount,
              chapterCount: s.chapters.length,
            },
            tags: (s.tags && s.tags.length > 0) ? {
              warnings: s.tags.filter((st: any) => st.tag.type === "WARNING").map((st: any) => st.tag.name),
              pairings: s.tags.filter((st: any) => st.tag.type === "RELATIONSHIP").map((st: any) => st.tag.name),
              characters: s.tags.filter((st: any) => st.tag.type === "CHARACTER").map((st: any) => st.tag.name),
              general: s.tags.filter((st: any) => st.tag.type === "GENERAL").map((st: any) => st.tag.name),
            } : {
              warnings: (s.isExplicit18Plus || s.rating === "EXPLICIT") ? ["Explicit Content"] : [],
              pairings: [],
              characters: [],
              general: ["Serialized", "Popular"],
            },
            updatedAt: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : "Recently",
            chapters: s.chapters.map((ch) => mapDbChapter(ch, isAuthorOrStaff, unlockedChapterIds)),
          };
        }

        // Database is authoritative: Return PostgreSQL stories directly
        return NextResponse.json(
          { stories: storiesMap, source: "postgresql-neon-database" },
          {
            headers: {
              "Cache-Control": "no-store, no-cache, must-revalidate",
            },
          }
        );
      }
    }
  } catch (error: any) {
    console.warn("Prisma query in /api/stories fell back to mock:", error?.message);
  }

  return NextResponse.json(
    { stories: mockStories, source: "mock-baseline" },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession();
    const body = await request.json();
    const { story } = body;

    if (!story || !story.slug) {
      return NextResponse.json({ success: false, message: "Invalid story data" }, { status: 400 });
    }

    // Check if story already exists to protect against unauthorized modifications
    const existingStory = await prisma.story.findUnique({
      where: { slug: story.slug },
      include: { author: true },
    });

    if (existingStory) {
      const isOwnerOrStaff = Boolean(
        session &&
        (
          session.username?.toLowerCase() === existingStory.author.username?.toLowerCase() ||
          session.role === "SUPER_ADMIN" ||
          session.role === "ADMIN" ||
          session.role === "MODERATOR"
        )
      );

      // If user session is active and is neither owner nor staff, block modification
      if (session && !isOwnerOrStaff) {
        return NextResponse.json(
          { success: false, message: "Unauthorized: You do not have permission to modify this story." },
          { status: 403 }
        );
      }
    }

    // Ensure default creator user exists as baseline fallback
    let creator = await prisma.user.findFirst({
      where: {
        OR: [{ username: "valerius_f" }, { email: "creator@ficforge.org" }],
      },
    });

    if (!creator) {
      creator = await prisma.user.create({
        data: {
          id: "user-creator-demo",
          email: "creator@ficforge.org",
          username: "valerius_f",
          role: "CREATOR",
          isVerified: true,
          profile: {
            create: {
              displayName: "Valerius Frost",
              bio: "Author of high fantasy, space opera & serialized epics.",
              avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            },
          },
        },
      });
    }

    // Determine the actual author: Link to authenticated session user or story author
    let targetAuthorId = creator.id;
    const sessionUserId = session?.id || session?.userId;
    if (sessionUserId) {
      const u = await prisma.user.findUnique({ where: { id: sessionUserId } });
      if (u) targetAuthorId = u.id;
    } else if (session?.username) {
      const u = await prisma.user.findFirst({ where: { username: session.username } });
      if (u) targetAuthorId = u.id;
    } else if (story.author?.username) {
      const u = await prisma.user.findFirst({ where: { username: story.author.username } });
      if (u) targetAuthorId = u.id;
    }

    // Upsert story in PostgreSQL
    const dbStory = await prisma.story.upsert({
      where: { slug: story.slug },
      update: {
        title: story.title,
        synopsis: story.synopsis || "",
        coverImageUrl: story.coverImageUrl || "",
        classification: story.classification === "FANFICTION" ? "FANFICTION" : "ORIGINAL",
        rating: story.rating === "EXPLICIT" ? "EXPLICIT" : story.rating === "MATURE" ? "MATURE" : story.rating === "GENERAL" ? "GENERAL" : "TEEN",
        isExplicit18Plus: story.rating === "EXPLICIT",
        status: story.status === "COMPLETED" ? "COMPLETED" : "ONGOING",
        viewCount: story.stats?.views || 100,
        likeCount: story.stats?.likes || 10,
        bookmarkCount: story.stats?.bookmarks || 5,
      },
      create: {
        id: story.id || `story-${story.slug}`,
        authorId: targetAuthorId,
        title: story.title,
        slug: story.slug,
        synopsis: story.synopsis || "",
        coverImageUrl: story.coverImageUrl || "",
        classification: story.classification === "FANFICTION" ? "FANFICTION" : "ORIGINAL",
        rating: story.rating === "EXPLICIT" ? "EXPLICIT" : story.rating === "MATURE" ? "MATURE" : story.rating === "GENERAL" ? "GENERAL" : "TEEN",
        isExplicit18Plus: story.rating === "EXPLICIT",
        status: story.status === "COMPLETED" ? "COMPLETED" : "ONGOING",
        viewCount: story.stats?.views || 100,
        likeCount: story.stats?.likes || 10,
        bookmarkCount: story.stats?.bookmarks || 5,
      },
    });

    // Save/sync chapters directly to PostgreSQL
    if (story.chapters && Array.isArray(story.chapters)) {
      const canMonetizeFastPass =
        dbStory.classification === "ORIGINAL" &&
        dbStory.rating !== "EXPLICIT" &&
        !dbStory.isExplicit18Plus;

      for (const ch of story.chapters) {
        const allowFastPassCheck = Boolean(canMonetizeFastPass && ch.isFastPass);
        if (allowFastPassCheck && ch.fastPassPriceSparks !== undefined && ch.fastPassPriceSparks !== null) {
          const submittedPrice = Number(ch.fastPassPriceSparks);
          if (!Number.isFinite(submittedPrice) || submittedPrice < MIN_FAST_PASS_SPARKS) {
            return NextResponse.json(
              {
                success: false,
                message: `Minimum Fast Pass unlock fee is ${MIN_FAST_PASS_SPARKS} Sparks for Original Fiction.`,
              },
              { status: 400 }
            );
          }
        }
      }

      for (const ch of story.chapters) {
        const chNum = Number(ch.number) || 1;
        const isSched = Boolean(ch.isScheduled || (ch.publishedAt && String(ch.publishedAt).startsWith("Scheduled")));
        const isPub = isSched ? false : (ch.isPublished !== undefined ? ch.isPublished : true);
        const schedDate = ch.scheduledPublishAt
          ? new Date(ch.scheduledPublishAt)
          : isSched
          ? new Date(Date.now() + 86400000 * 2)
          : null;
        const pubDate = isPub
          ? (ch.publishedAt && !String(ch.publishedAt).startsWith("Scheduled") ? new Date(ch.publishedAt) : new Date())
          : null;

        const allowFastPass = Boolean(canMonetizeFastPass && ch.isFastPass);
        const fpPrice = allowFastPass
          ? Math.max(MIN_FAST_PASS_SPARKS, Number(ch.fastPassPriceSparks) || 50)
          : 0;
        const isPermanentFastPass = Boolean(allowFastPass && ch.fastPassPermanent);
        let fpUnlockAt: Date | null = null;
        if (allowFastPass && !isPermanentFastPass) {
          const parsedFpDate = ch.fastPassUnlockAt ? new Date(ch.fastPassUnlockAt) : null;
          if (parsedFpDate && !isNaN(parsedFpDate.getTime())) {
            fpUnlockAt = parsedFpDate;
          } else if (schedDate) {
            fpUnlockAt = schedDate;
          } else {
            fpUnlockAt = new Date(Date.now() + 7 * 86400000);
          }
        }

        await prisma.chapter.upsert({
          where: {
            storyId_chapterNumber: {
              storyId: dbStory.id,
              chapterNumber: chNum,
            },
          },
          update: {
            slug: ch.slug || `chapter-${chNum}`,
            title: ch.title || `Chapter ${chNum}`,
            content: Array.isArray(ch.content) ? ch.content.join("\n\n") : (ch.content || ""),
            wordCount: ch.wordCount || 0,
            orderIndex: chNum,
            topAuthorNote: ch.topAuthorNote || null,
            bottomAuthorNote: ch.bottomAuthorNote || null,
            isPublished: isPub,
            publishedAt: pubDate,
            scheduledPublishAt: schedDate,
            isFastPass: allowFastPass,
            fastPassPriceSparks: fpPrice,
            fastPassUnlockAt: fpUnlockAt,
          },
          create: {
            storyId: dbStory.id,
            slug: ch.slug || `chapter-${chNum}`,
            title: ch.title || `Chapter ${chNum}`,
            content: Array.isArray(ch.content) ? ch.content.join("\n\n") : (ch.content || ""),
            wordCount: ch.wordCount || 0,
            chapterNumber: chNum,
            orderIndex: chNum,
            topAuthorNote: ch.topAuthorNote || null,
            bottomAuthorNote: ch.bottomAuthorNote || null,
            isPublished: isPub,
            publishedAt: pubDate,
            scheduledPublishAt: schedDate,
            isFastPass: allowFastPass,
            fastPassPriceSparks: fpPrice,
            fastPassUnlockAt: fpUnlockAt,
          },
        });
      }
    }

    return NextResponse.json({ success: true, story: dbStory });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error?.message || "Server error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const authorUsername = searchParams.get("authorUsername");
    const storySlug = searchParams.get("storySlug");
    const chapterSlug = searchParams.get("chapterSlug");
    const action = searchParams.get("action");

    const isStaff = Boolean(
      session && (session.role === "SUPER_ADMIN" || session.role === "ADMIN" || session.role === "MODERATOR")
    );

    // 1. DELETE ALL STORIES (Staff/Admin ONLY)
    if (action === "delete_all") {
      if (session && !isStaff) {
        return NextResponse.json({ success: false, message: "Forbidden: Admin privileges required." }, { status: 403 });
      }
      await prisma.spotlightPromotion.deleteMany();
      await prisma.chapter.deleteMany();
      await prisma.story.deleteMany();
      return NextResponse.json({ success: true, message: "All stories deleted from PostgreSQL database." });
    }

    // 2. DELETE SINGLE CHAPTER
    if (chapterSlug && (storySlug || slug)) {
      const targetStorySlug = (storySlug || slug)!;
      const story = await prisma.story.findUnique({
        where: { slug: targetStorySlug },
        include: { author: true },
      });

      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found in database." }, { status: 404 });
      }

      const isOwnerOrStaff = Boolean(
        session &&
        (
          session.username?.toLowerCase() === story.author?.username?.toLowerCase() ||
          isStaff
        )
      );

      if (session && !isOwnerOrStaff) {
        return NextResponse.json({ success: false, message: "Unauthorized: You do not own this story." }, { status: 403 });
      }

      await prisma.chapter.deleteMany({
        where: {
          storyId: story.id,
          slug: chapterSlug,
        },
      });

      return NextResponse.json({
        success: true,
        message: `Chapter "${chapterSlug}" deleted successfully.`,
      });
    }

    // 3. DELETE SINGLE STORY
    if (slug) {
      const existing = await prisma.story.findUnique({
        where: { slug },
        include: { author: true },
      });

      if (existing) {
        const isOwnerOrStaff = Boolean(
          session &&
          (
            session.username?.toLowerCase() === existing.author?.username?.toLowerCase() ||
            isStaff
          )
        );

        if (session && !isOwnerOrStaff) {
          return NextResponse.json({ success: false, message: "Unauthorized: You do not own this story." }, { status: 403 });
        }

        await prisma.bookmark.deleteMany({
          where: { storyId: existing.id },
        });
        await prisma.spotlightPromotion.deleteMany({
          where: { storyId: existing.id },
        });
        await prisma.chapter.deleteMany({
          where: { storyId: existing.id },
        });
        await prisma.readingHistory.deleteMany({
          where: { storyId: existing.id },
        });
        await prisma.story.delete({
          where: { id: existing.id },
        });

        // Record immutable audit log
        await recordAuditLog({
          moderatorId: session?.id || "admin_master",
          moderatorName: session?.username || session?.name || "Super Admin",
          moderatorEmail: session?.email || "admin@ficforge.org",
          actionType: "STORY_DELETED",
          targetType: "STORY",
          targetId: existing.id,
          targetTitle: existing.title,
          details: `Story "${existing.title}" and all its chapters permanently deleted from database by ${session?.role || "Staff"}.`,
          reason: "Super Admin Permanent Purge",
        });
      }

      return NextResponse.json({
        success: true,
        message: `Story "${slug}" permanently deleted from PostgreSQL.`,
      });
    }

    return NextResponse.json({ success: false, message: "Invalid parameters for deletion." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error?.message || "Failed to delete" }, { status: 500 });
  }
}
