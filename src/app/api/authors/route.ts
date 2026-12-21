import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { ensureAuthorFollowTable } from "@/lib/followHelper";
import { mockStories } from "@/data/mockStories";

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";

export async function GET(req: NextRequest) {
  await connection();
  try {
    await ensureAuthorFollowTable();

    const session = await getServerSession();
    const { searchParams } = new URL(req.url);
    const usernameParam = searchParams.get("username")?.trim();

    let followedSet = new Set<string>();
    if (session?.id) {
      const userFollows = await prisma.authorFollow.findMany({
        where: { followerId: session.id },
        select: { authorId: true },
      });
      followedSet = new Set(userFollows.map((f) => f.authorId));
    }

    // 1. SINGLE AUTHOR PROFILE DETAIL (/author/[username])
    if (usernameParam) {
      const dbUser = await prisma.user.findFirst({
        where: {
          username: { equals: usernameParam, mode: "insensitive" },
        },
        include: {
          profile: true,
          _count: {
            select: { followers: true },
          },
          stories: {
            where: { status: { not: "DRAFT" } },
            include: {
              chapters: {
                orderBy: { chapterNumber: "asc" },
                select: {
                  id: true,
                  chapterNumber: true,
                  slug: true,
                  title: true,
                  wordCount: true,
                  isPublished: true,
                  scheduledPublishAt: true,
                  publishedAt: true,
                  isFastPass: true,
                  fastPassPriceSparks: true,
                },
              },
              genres: { include: { genre: true } },
              fandoms: { include: { fandom: true } },
            },
            orderBy: { updatedAt: "desc" },
          },
        },
      });

      const isHiddenStaff =
        dbUser &&
        (["SUPER_ADMIN", "MODERATOR", "SUPPORT"].includes(dbUser.role) ||
          ((dbUser.username.toLowerCase() === "admin" ||
            dbUser.username.toLowerCase() === "admin_forge" ||
            ["admin@ficforge.org", "direct@ficforge.org", "support@ficforge.org", "moderation@ficforge.org"].includes(
              dbUser.email.toLowerCase()
            )) &&
            dbUser.stories.length === 0));

      if (dbUser && !isHiddenStaff) {
        const mappedStories = dbUser.stories.map((s) => {
          const genres =
            s.genres && s.genres.length > 0
              ? s.genres.map((g) => g.genre.name)
              : s.classification === "FANFICTION"
              ? ["Fanfiction", "Adventure"]
              : ["Original", "Fantasy"];
          const fandom = s.fandoms?.[0]?.fandom?.name || undefined;

          return {
            id: s.id,
            slug: s.slug,
            title: s.title,
            synopsis: s.synopsis,
            coverImageUrl: s.coverImageUrl || "",
            classification: s.classification,
            rating: s.rating,
            status: s.status,
            fandom,
            genres,
            stats: {
              chapterCount: s.chapters.length,
              words: s.chapters.reduce((acc, c) => acc + (c.wordCount || 0), 0),
              views: s.viewCount,
              likes: s.likeCount,
              bookmarks: s.bookmarkCount,
            },
            updatedAt: s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : "Recently",
          };
        });

        const totalViews = dbUser.stories.reduce((acc, s) => acc + (s.viewCount || 0), 0);
        const totalLikes = dbUser.stories.reduce((acc, s) => acc + (s.likeCount || 0), 0);
        const totalChapters = dbUser.stories.reduce((acc, s) => acc + s.chapters.length, 0);

        return NextResponse.json(
          {
            success: true,
            author: {
              id: dbUser.id,
              username: dbUser.username,
              name: dbUser.profile?.displayName || dbUser.username,
              avatarUrl: dbUser.profile?.avatarUrl || DEFAULT_AVATAR,
              bannerUrl: dbUser.profile?.bannerUrl || null,
              bio: dbUser.profile?.bio || "Story author on FicForge.",
              isVerified: dbUser.isVerified,
              website: dbUser.profile?.website || null,
              twitter: dbUser.profile?.twitter || null,
              discord: dbUser.profile?.discord || null,
              joinedAt: dbUser.createdAt.toISOString(),
              followersCount: dbUser._count.followers,
              storiesCount: mappedStories.length,
              totalViews,
              totalLikes,
              totalChapters,
              isFollowing: followedSet.has(dbUser.id),
              isSelf: Boolean(session?.id && session.id === dbUser.id),
            },
            stories: mappedStories,
          },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
        );
      }

      // Fallback check against baseline mockStories if author hasn't been synced into DB yet
      const matchingMocks = Object.values(mockStories).filter(
        (s) => s.author?.username?.toLowerCase() === usernameParam.toLowerCase()
      );

      if (matchingMocks.length > 0) {
        const first = matchingMocks[0];
        return NextResponse.json({
          success: true,
          author: {
            id: first.author.username,
            username: first.author.username,
            name: first.author.name,
            avatarUrl: first.author.avatarUrl || DEFAULT_AVATAR,
            bannerUrl: null,
            bio: first.author.bio || "Author on FicForge.",
            isVerified: Boolean(first.author.isVerified),
            website: null,
            twitter: null,
            discord: null,
            joinedAt: new Date().toISOString(),
            followersCount: 0,
            storiesCount: matchingMocks.length,
            totalViews: matchingMocks.reduce((acc, s) => acc + (s.stats?.views || 0), 0),
            totalLikes: matchingMocks.reduce((acc, s) => acc + (s.stats?.likes || 0), 0),
            totalChapters: matchingMocks.reduce((acc, s) => acc + (s.chapters?.length || 0), 0),
            isFollowing: false,
            isSelf: Boolean(
              session?.username &&
                session.username.toLowerCase() === first.author.username.toLowerCase()
            ),
          },
          stories: matchingMocks.map((s) => ({
            id: s.id,
            slug: s.slug,
            title: s.title,
            synopsis: s.synopsis,
            coverImageUrl: s.coverImageUrl,
            classification: s.classification,
            rating: s.rating,
            status: s.status,
            fandom: s.fandom,
            genres: s.genres,
            stats: s.stats,
            updatedAt: s.updatedAt,
          })),
        });
      }

      return NextResponse.json(
        { success: false, message: "Author not found." },
        { status: 404 }
      );
    }

    // 2. BROWSE AUTHORS DIRECTORY (/browse?tab=authors)
    // Show real authors who have at least 1 published story, strictly excluding admin/staff accounts
    const dbAuthors = await prisma.user.findMany({
      where: {
        stories: { some: { status: { not: "DRAFT" } } },
        role: { notIn: ["SUPER_ADMIN", "MODERATOR", "SUPPORT"] },
        NOT: [
          { username: { equals: "admin", mode: "insensitive" } },
          { username: { equals: "admin_forge", mode: "insensitive" } },
          { email: { equals: "admin@ficforge.org", mode: "insensitive" } },
          { email: { equals: "direct@ficforge.org", mode: "insensitive" } },
          { email: { equals: "support@ficforge.org", mode: "insensitive" } },
          { email: { equals: "moderation@ficforge.org", mode: "insensitive" } },
        ],
      },
      include: {
        profile: true,
        _count: {
          select: {
            followers: true,
          },
        },
        stories: {
          where: { status: { not: "DRAFT" } },
          select: {
            id: true,
            title: true,
            slug: true,
            classification: true,
            viewCount: true,
            likeCount: true,
            genres: { include: { genre: true } },
            fandoms: { include: { fandom: true } },
          },
        },
      },
    });

    const authorMap = new Map<string, any>();

    for (const u of dbAuthors) {
      if (u.stories.length === 0) continue;
      const genresSet = new Set<string>();
      const fandomsSet = new Set<string>();
      const classificationsSet = new Set<string>();
      let totalViews = 0;
      let totalLikes = 0;

      for (const s of u.stories) {
        totalViews += s.viewCount || 0;
        totalLikes += s.likeCount || 0;
        classificationsSet.add(s.classification);
        s.genres.forEach((g) => genresSet.add(g.genre.name));
        s.fandoms.forEach((f) => fandomsSet.add(f.fandom.name));
      }

      authorMap.set(u.username.toLowerCase(), {
        id: u.id,
        username: u.username,
        name: u.profile?.displayName || u.username,
        avatarUrl: u.profile?.avatarUrl || DEFAULT_AVATAR,
        bio: u.profile?.bio || "Story author on FicForge.",
        isVerified: u.isVerified,
        storiesCount: u.stories.length,
        followersCount: u._count.followers,
        totalViews,
        totalLikes,
        genres: Array.from(genresSet).slice(0, 4),
        fandoms: Array.from(fandomsSet).slice(0, 3),
        classifications: Array.from(classificationsSet),
        recentStories: u.stories.slice(0, 2).map((s) => ({ title: s.title, slug: s.slug })),
        isFollowing: followedSet.has(u.id),
        isSelf: Boolean(session?.id && session.id === u.id),
      });
    }

    // Merge baseline mock authors if not already in DB map
    for (const s of Object.values(mockStories)) {
      const uname = s.author?.username;
      if (!uname) continue;
      const key = uname.toLowerCase();
      if (!authorMap.has(key)) {
        authorMap.set(key, {
          id: uname,
          username: uname,
          name: s.author.name,
          avatarUrl: s.author.avatarUrl || DEFAULT_AVATAR,
          bio: s.author.bio || "Author on FicForge.",
          isVerified: Boolean(s.author.isVerified),
          storiesCount: 1,
          followersCount: 0,
          totalViews: s.stats?.views || 0,
          totalLikes: s.stats?.likes || 0,
          genres: (s.genres || []).slice(0, 4),
          fandoms: s.fandom ? [s.fandom] : [],
          classifications: [s.classification],
          recentStories: [{ title: s.title, slug: s.slug }],
          isFollowing: false,
          isSelf: false,
        });
      }
    }

    const authors = Array.from(authorMap.values()).sort(
      (a, b) =>
        b.storiesCount - a.storiesCount ||
        b.followersCount - a.followersCount ||
        b.totalViews - a.totalViews
    );

    return NextResponse.json(
      { success: true, authors },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error: any) {
    console.error("Authors API GET error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load authors directory." },
      { status: 500 }
    );
  }
}
