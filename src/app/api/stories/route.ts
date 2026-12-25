import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mockStories, StoryData } from "@/data/mockStories";
import { getServerSession, isStaffRole } from "@/lib/session";
import { recordAuditLog } from "@/lib/auditLogger";
import { MIN_FAST_PASS_SPARKS, CHAPTER_PRICE_STEP_SPARKS, isValidChapterPrice } from "@/lib/commerce";
import { ensureStoryPaidColumns, isStoryPaidEligible } from "@/lib/storyPaidHelper";
import { sendFicForgeEmail } from "@/lib/mailer";
import { newChapterDroppedTemplate, newStoryFromFollowedTemplate } from "@/lib/emailTemplates";

function mapDbChapter(
  ch: any,
  isAuthorOrStaff: boolean = false,
  unlockedChapterIds: Set<string> = new Set(),
  storyPaidEligible: boolean = true
) {
  const now = new Date();
  const isFirstChapter = Number(ch.chapterNumber) === 1;
  const isSched =
    !isFirstChapter &&
    !ch.isPublished &&
    Boolean(ch.scheduledPublishAt && new Date(ch.scheduledPublishAt) > now);
  const fastPassActive =
    storyPaidEligible &&
    !isFirstChapter &&
    Boolean(ch.isFastPass && (!ch.fastPassUnlockAt || new Date(ch.fastPassUnlockAt) > now));
  const isPermanent = Boolean(fastPassActive && !ch.fastPassUnlockAt);
  const hasUnlocked = isFirstChapter || unlockedChapterIds.has(ch.id);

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

  return {
    number: ch.chapterNumber,
    slug: ch.slug,
    title: ch.title,
    wordCount: ch.wordCount,
    isPublished: isFirstChapter ? true : ch.isPublished,
    isScheduled: isSched,
    scheduledPublishAt: ch.scheduledPublishAt ? new Date(ch.scheduledPublishAt).toISOString() : undefined,
    publishedAt: pubDateFormatted,
    isFastPass: fastPassActive && !hasUnlocked,
    fastPassPermanent: isPermanent,
    fastPassPriceSparks: fastPassActive ? ch.fastPassPriceSparks || 50 : undefined,
    fastPassUnlockAt: ch.fastPassUnlockAt
      ? `Free on ${new Date(ch.fastPassUnlockAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
      : fastPassActive
      ? "Locked until paid"
      : undefined,
    topAuthorNote: ch.topAuthorNote || undefined,
    bottomAuthorNote: ch.bottomAuthorNote || undefined,
    content,
  };
}

export async function GET(request: Request) {
  try {
    await ensureStoryPaidColumns();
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
          genres: { include: { genre: true } },
          fandoms: { include: { fandom: true } },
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

        if (s.status === "DRAFT" && !isAuthorOrStaff) {
          return NextResponse.json(
            { story: null, error: "This story is currently unpublished or under moderation review." },
            { status: 404 }
          );
        }

        const storyData: StoryData = {
          id: s.id,
          title: s.title,
          slug: s.slug,
          synopsis: s.synopsis,
          coverImageUrl: s.coverImageUrl || "",
          classification: s.classification as any,
          fandom: s.fandoms?.[0]?.fandom?.name || undefined,
          genres:
            s.genres && s.genres.length > 0
              ? s.genres.map((g: any) => g.genre.name)
              : s.classification === "FANFICTION"
              ? ["Fanfiction"]
              : ["Original"],
          rating: s.rating as any,
          status: s.status as any,
          monetizationMode: ((s as any).monetizationMode || "FREE") as any,
          chapterPriceSparks: (s as any).chapterPriceSparks || 50,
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
            general: [],
          },
          updatedAt: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : "Recently",
          chapters: s.chapters.map((ch) =>
            mapDbChapter(
              ch,
              isAuthorOrStaff,
              unlockedChapterIds,
              isStoryPaidEligible(s.classification, s.rating)
            )
          ),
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

    const isViewerStaff = Boolean(session && isStaffRole(session.role));
    const whereClause: any = {};
    if (authorUsername) {
      whereClause.author = { username: authorUsername };
      const isViewingOwn = Boolean(
        session?.username?.toLowerCase() === authorUsername.toLowerCase()
      );
      if (!isViewerStaff && !isViewingOwn) {
        whereClause.status = { not: "DRAFT" };
      }
    } else if (!isViewerStaff) {
      if (session?.id) {
        whereClause.OR = [{ status: { not: "DRAFT" } }, { authorId: session.id }];
      } else {
        whereClause.status = { not: "DRAFT" };
      }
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
        genres: {
          include: { genre: true },
        },
        fandoms: {
          include: { fandom: true },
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
            fandom: s.fandoms?.[0]?.fandom?.name || undefined,
            genres:
              s.genres && s.genres.length > 0
                ? s.genres.map((g: any) => g.genre.name)
                : s.classification === "FANFICTION"
                ? ["Fanfiction"]
                : ["Original"],
            rating: s.rating as any,
            status: s.status as any,
            monetizationMode: ((s as any).monetizationMode || "FREE") as any,
            chapterPriceSparks: (s as any).chapterPriceSparks || 50,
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
              general: [],
            },
            updatedAt: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : "Recently",
            chapters: s.chapters.map((ch) =>
              mapDbChapter(
                ch,
                isAuthorOrStaff,
                unlockedChapterIds,
                isStoryPaidEligible(s.classification, s.rating)
              )
            ),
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
    await ensureStoryPaidColumns();
    const session = await getServerSession();
    const body = await request.json();
    const { story } = body;

    if (!story || !story.slug) {
      return NextResponse.json({ success: false, message: "Invalid story data" }, { status: 400 });
    }

    // Check if story already exists to protect against unauthorized modifications
    const existingStory = await prisma.story.findUnique({
      where: { slug: story.slug },
      include: {
        author: true,
        chapters: { select: { isFastPass: true } },
      },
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

    await ensureStoryPaidColumns();

    const normalizedClass = story.classification === "FANFICTION" ? "FANFICTION" : "ORIGINAL";
    const normalizedRating =
      story.rating === "EXPLICIT"
        ? "EXPLICIT"
        : story.rating === "MATURE"
        ? "MATURE"
        : story.rating === "GENERAL"
        ? "GENERAL"
        : "TEEN";
    const paidEligible = isStoryPaidEligible(normalizedClass, normalizedRating);
    const requestedMode = String(story.monetizationMode || "FREE").toUpperCase();
    const resolvedMode =
      paidEligible && (requestedMode === "SCHEDULED" || requestedMode === "COMPLETE_PAID")
        ? requestedMode
        : "FREE";
    const resolvedStoryPrice =
      resolvedMode !== "FREE" ? Number(story.chapterPriceSparks || 50) : 50;

    if (resolvedMode !== "FREE" && !isValidChapterPrice(resolvedStoryPrice)) {
      return NextResponse.json(
        {
          success: false,
          message: `Chapter unlock fee must be at least ${MIN_FAST_PASS_SPARKS} Sparks in increments of ${CHAPTER_PRICE_STEP_SPARKS}.`,
        },
        { status: 400 }
      );
    }

    const isStaff = isStaffRole(session?.role);

    if (existingStory && !isStaff) {
      const existingIsPaid =
        isStoryPaidEligible(existingStory.classification, existingStory.rating) &&
        ((existingStory as any).monetizationMode !== "FREE" ||
          existingStory.chapters.some((c) => c.isFastPass));

      if (existingIsPaid) {
        const attemptedMetadataChange =
          (story.rating && story.rating !== existingStory.rating) ||
          (story.classification && story.classification !== existingStory.classification) ||
          (story.title && story.title.trim() !== existingStory.title.trim()) ||
          (story.synopsis !== undefined && story.synopsis.trim() !== existingStory.synopsis.trim()) ||
          (story.monetizationMode &&
            story.monetizationMode !== ((existingStory as any).monetizationMode || "FREE"));

        if (attemptedMetadataChange) {
          return NextResponse.json(
            {
              success: false,
              message:
                "Paid Original + 18+ stories are locked against editing after publishing. You can add chapters or delete the story.",
            },
            { status: 403 }
          );
        }
      }
    }

    // Upsert story in PostgreSQL
    const dbStory = await prisma.story.upsert({
      where: { slug: story.slug },
      update: {
        title: story.title,
        synopsis: story.synopsis || "",
        coverImageUrl: story.coverImageUrl || "",
        classification: normalizedClass,
        rating: normalizedRating,
        isExplicit18Plus: normalizedRating === "EXPLICIT",
        monetizationMode: resolvedMode,
        chapterPriceSparks: Math.max(MIN_FAST_PASS_SPARKS, Math.floor(resolvedStoryPrice)),
        status: story.status === "COMPLETED" ? "COMPLETED" : "ONGOING",
      },
      create: {
        id: story.id || `story-${story.slug}`,
        authorId: targetAuthorId,
        title: story.title,
        slug: story.slug,
        synopsis: story.synopsis || "",
        coverImageUrl: story.coverImageUrl || "",
        classification: normalizedClass,
        rating: normalizedRating,
        isExplicit18Plus: normalizedRating === "EXPLICIT",
        monetizationMode: resolvedMode,
        chapterPriceSparks: Math.max(MIN_FAST_PASS_SPARKS, Math.floor(resolvedStoryPrice)),
        status: story.status === "COMPLETED" ? "COMPLETED" : "ONGOING",
        viewCount: 0,
        likeCount: 0,
        bookmarkCount: 0,
      },
    });

    // Persist Story Tags (warnings, pairings, characters, general) to PostgreSQL
    if (story.tags && typeof story.tags === "object") {
      const tagEntries: { name: string; type: "GENERAL" | "WARNING" | "CHARACTER" | "RELATIONSHIP" }[] = [];
      const addList = (arr: unknown, type: "GENERAL" | "WARNING" | "CHARACTER" | "RELATIONSHIP") => {
        if (!Array.isArray(arr)) return;
        for (const item of arr) {
          const clean = String(item || "").trim();
          if (clean) tagEntries.push({ name: clean, type });
        }
      };
      addList(story.tags.general, "GENERAL");
      addList(story.tags.warnings, "WARNING");
      addList(story.tags.characters, "CHARACTER");
      addList(story.tags.pairings, "RELATIONSHIP");

      await prisma.storyTag.deleteMany({ where: { storyId: dbStory.id } });
      const seenSlugs = new Set<string>();
      for (const entry of tagEntries) {
        const tagSlug = entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        if (!tagSlug || seenSlugs.has(tagSlug)) continue;
        seenSlugs.add(tagSlug);
        try {
          const tagRecord = await prisma.tag.upsert({
            where: { slug: tagSlug },
            create: { name: entry.name, slug: tagSlug, type: entry.type },
            update: {},
          });
          await prisma.storyTag.upsert({
            where: { storyId_tagId: { storyId: dbStory.id, tagId: tagRecord.id } },
            create: { storyId: dbStory.id, tagId: tagRecord.id },
            update: {},
          });
        } catch {
          // Handle unique name collision gracefully
          const existingByName = await prisma.tag.findFirst({
            where: { name: { equals: entry.name, mode: "insensitive" } },
          });
          if (existingByName) {
            await prisma.storyTag.upsert({
              where: { storyId_tagId: { storyId: dbStory.id, tagId: existingByName.id } },
              create: { storyId: dbStory.id, tagId: existingByName.id },
              update: {},
            }).catch(() => {});
          }
        }
      }
    }

    // Persist Story Genres to PostgreSQL
    if (Array.isArray(story.genres)) {
      await prisma.storyGenre.deleteMany({ where: { storyId: dbStory.id } });
      for (const g of story.genres) {
        const cleanGenre = String(g || "").trim();
        const genreSlug = cleanGenre.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        if (!cleanGenre || !genreSlug) continue;
        try {
          const genreRecord = await prisma.genre.upsert({
            where: { slug: genreSlug },
            create: { name: cleanGenre, slug: genreSlug },
            update: {},
          });
          await prisma.storyGenre.upsert({
            where: { storyId_genreId: { storyId: dbStory.id, genreId: genreRecord.id } },
            create: { storyId: dbStory.id, genreId: genreRecord.id },
            update: {},
          });
        } catch {}
      }
    }

    // Persist Story Fandom to PostgreSQL
    if (typeof story.fandom === "string" && story.fandom.trim()) {
      const cleanFandom = story.fandom.trim();
      const fandomSlug = cleanFandom.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (fandomSlug) {
        await prisma.storyFandom.deleteMany({ where: { storyId: dbStory.id } });
        try {
          const fandomRecord = await prisma.fandom.upsert({
            where: { slug: fandomSlug },
            create: { name: cleanFandom, slug: fandomSlug },
            update: {},
          });
          await prisma.storyFandom.upsert({
            where: { storyId_fandomId: { storyId: dbStory.id, fandomId: fandomRecord.id } },
            create: { storyId: dbStory.id, fandomId: fandomRecord.id },
            update: {},
          });
        } catch {}
      }
    }

    const isBrandNewStory = !existingStory;
    const newlyPublishedChapters: { chapterNumber: number; title: string; slug: string }[] = [];

    // Save/sync chapters directly to PostgreSQL
    // Paid / Fast Pass is strictly eligible ONLY for Original + Explicit (18+), and Chapter 1 is ALWAYS Free & Unlocked.
    if (story.chapters && Array.isArray(story.chapters)) {
      const canMonetizeFastPass = isStoryPaidEligible(dbStory.classification, dbStory.rating);
      const existingChapterRows = await prisma.chapter.findMany({
        where: { storyId: dbStory.id },
        select: { chapterNumber: true, isPublished: true },
      });
      const prevPublishedMap = new Map(
        existingChapterRows.map((c) => [c.chapterNumber, Boolean(c.isPublished)])
      );

      for (const ch of story.chapters) {
        const chNumCheck = Number(ch.number) || 1;
        const allowFastPassCheck = chNumCheck > 1 && Boolean(canMonetizeFastPass && ch.isFastPass);
        if (allowFastPassCheck && ch.fastPassPriceSparks !== undefined && ch.fastPassPriceSparks !== null) {
          const submittedPrice = Number(ch.fastPassPriceSparks);
          if (!isValidChapterPrice(submittedPrice)) {
            return NextResponse.json(
              {
                success: false,
                message: `Fast Pass unlock fee must be at least ${MIN_FAST_PASS_SPARKS} Sparks in increments of ${CHAPTER_PRICE_STEP_SPARKS} for Original + 18+ stories.`,
              },
              { status: 400 }
            );
          }
        }
      }

      for (const ch of story.chapters) {
        const chNum = Number(ch.number) || 1;
        const isFirstChapter = chNum === 1;
        const allowFastPass = !isFirstChapter && Boolean(canMonetizeFastPass && ch.isFastPass);
        const isPermanent = Boolean(allowFastPass && ch.fastPassPermanent);

        const isSched = isFirstChapter
          ? false
          : isPermanent
          ? false
          : Boolean(ch.isScheduled || (ch.publishedAt && String(ch.publishedAt).startsWith("Scheduled")));
        const isPub = isFirstChapter ? true : isPermanent ? true : isSched ? false : ch.isPublished !== undefined ? ch.isPublished : true;
        const schedDate = isSched
          ? ch.scheduledPublishAt
            ? new Date(ch.scheduledPublishAt)
            : new Date(Date.now() + 86400000 * 2)
          : null;
        const pubDate = isPub
          ? ch.publishedAt && !String(ch.publishedAt).startsWith("Scheduled") && !isNaN(new Date(ch.publishedAt).getTime())
            ? new Date(ch.publishedAt)
            : new Date()
          : null;

        const fpPrice = allowFastPass
          ? Math.max(MIN_FAST_PASS_SPARKS, Number(ch.fastPassPriceSparks) || resolvedStoryPrice || 50)
          : 0;
        let fpUnlockAt: Date | null = null;
        if (allowFastPass && !isPermanent) {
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
        if (isPub && !prevPublishedMap.get(chNum)) {
          newlyPublishedChapters.push({
            chapterNumber: chNum,
            title: ch.title || `Chapter ${chNum}`,
            slug: ch.slug || `chapter-${chNum}`,
          });
        }
      }
    }

    // Dispatch in-app + email notifications to followers & bookmarked readers (non-blocking)
    if (dbStory.status !== "DRAFT" && (isBrandNewStory || newlyPublishedChapters.length > 0)) {
      recordAuditLog({
        moderatorId: dbStory.authorId,
        moderatorName: session?.username || story.author?.username || "creator",
        moderatorEmail: session?.email || "creator@ficforge.org",
        actionType: (isBrandNewStory ? "STORY_PUBLISHED" : "CHAPTER_PUBLISHED") as any,
        targetType: isBrandNewStory ? "STORY" : "CHAPTER",
        targetId: dbStory.id,
        targetTitle: dbStory.title,
        details: isBrandNewStory
          ? `New story published: "${dbStory.title}" (${dbStory.classification} • ${dbStory.rating})`
          : `Published ${newlyPublishedChapters.length} chapter(s) in "${dbStory.title}" (up to Ch. ${newlyPublishedChapters[newlyPublishedChapters.length - 1].chapterNumber})`,
      }).catch(() => {});

      (async () => {
        try {
          const [authorRow, followers, bookmarks] = await Promise.all([
            prisma.user.findUnique({
              where: { id: dbStory.authorId },
              select: { username: true, profile: { select: { displayName: true } } },
            }),
            prisma.authorFollow.findMany({
              where: { authorId: dbStory.authorId },
              select: { follower: { select: { id: true, email: true } } },
              take: 250,
            }),
            isBrandNewStory
              ? Promise.resolve([])
              : prisma.bookmark.findMany({
                  where: { storyId: dbStory.id },
                  select: { user: { select: { id: true, email: true } } },
                  take: 250,
                }),
          ]);

          const authorDisplay = authorRow?.profile?.displayName || `@${authorRow?.username || "author"}`;
          const recipientMap = new Map<string, { id: string; email: string }>();
          for (const f of followers) {
            if (f.follower && f.follower.id !== dbStory.authorId) {
              recipientMap.set(f.follower.id, f.follower);
            }
          }
          for (const b of bookmarks) {
            if (b.user && b.user.id !== dbStory.authorId) {
              recipientMap.set(b.user.id, b.user);
            }
          }
          const recipients = Array.from(recipientMap.values());
          if (recipients.length === 0) return;

          if (isBrandNewStory) {
            const tpl = newStoryFromFollowedTemplate({
              authorName: authorDisplay,
              storyTitle: dbStory.title,
              storySlug: dbStory.slug,
              synopsis: dbStory.synopsis || "",
            });
            await Promise.allSettled(
              recipients.flatMap((r) => [
                prisma.notification.create({
                  data: {
                    userId: r.id,
                    type: "SYSTEM",
                    title: `📖 New Story Published: ${dbStory.title}`,
                    message: `${authorDisplay} published a new story "${dbStory.title}".`,
                    storyId: dbStory.id,
                    storyTitle: dbStory.title,
                    storySlug: dbStory.slug,
                    actionTaken: "New Story Published",
                    isAppealable: false,
                  },
                }),
                sendFicForgeEmail({
                  to: r.email,
                  subject: tpl.subject,
                  html: tpl.html,
                  text: tpl.text,
                  sender: "SUPPORT",
                  category: "READER",
                  templateKey: "NEW_STORY_FROM_FOLLOWED",
                  userId: r.id,
                  preferenceKey: "notifyNewStoryFromFollowed",
                  idempotencyKey: `new-story:${dbStory.id}:${r.id}`,
                }),
              ])
            );
          } else {
            const latestCh = newlyPublishedChapters[newlyPublishedChapters.length - 1];
            const tpl = newChapterDroppedTemplate({
              authorName: authorDisplay,
              storyTitle: dbStory.title,
              storySlug: dbStory.slug,
              chapterTitle: latestCh.title,
              chapterSlug: latestCh.slug,
              chapterNumber: latestCh.chapterNumber,
            });
            const chLabel =
              newlyPublishedChapters.length > 1
                ? `${newlyPublishedChapters.length} new chapters (up to Ch. ${latestCh.chapterNumber})`
                : `Chapter ${latestCh.chapterNumber}: ${latestCh.title}`;
            await Promise.allSettled(
              recipients.flatMap((r) => [
                prisma.notification.create({
                  data: {
                    userId: r.id,
                    type: "SYSTEM",
                    title: `📖 New Chapter: ${dbStory.title}`,
                    message: `${authorDisplay} published ${chLabel} in "${dbStory.title}".`,
                    storyId: dbStory.id,
                    storyTitle: dbStory.title,
                    storySlug: dbStory.slug,
                    actionTaken: "New Chapter Published",
                    isAppealable: false,
                  },
                }),
                sendFicForgeEmail({
                  to: r.email,
                  subject: tpl.subject,
                  html: tpl.html,
                  text: tpl.text,
                  sender: "SUPPORT",
                  category: "READER",
                  templateKey: "NEW_CHAPTER_DROPPED",
                  userId: r.id,
                  preferenceKey: "notifyNewStoryFromFollowed",
                  idempotencyKey: `new-chap:${dbStory.id}:${latestCh.chapterNumber}:${r.id}`,
                }),
              ])
            );
          }
        } catch (notifyErr) {
          console.warn("Story/chapter publish notification error:", notifyErr);
        }
      })();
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
