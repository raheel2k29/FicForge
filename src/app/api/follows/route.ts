import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { ensureAuthorFollowTable } from "@/lib/followHelper";

export async function GET() {
  await connection();
  try {
    await ensureAuthorFollowTable();

    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({
        success: true,
        authenticated: false,
        following: [],
        followingIds: [],
        followingUsernames: [],
        followingCount: 0,
      });
    }

    const follows = await prisma.authorFollow.findMany({
      where: { followerId: session.id },
      include: {
        author: {
          include: {
            profile: true,
            _count: {
              select: {
                followers: true,
                stories: true,
              },
            },
            stories: {
              where: { status: { not: "DRAFT" } },
              select: {
                id: true,
                title: true,
                slug: true,
                viewCount: true,
                likeCount: true,
                updatedAt: true,
                chapters: {
                  where: { isPublished: true },
                  orderBy: { chapterNumber: "desc" },
                  take: 1,
                  select: {
                    chapterNumber: true,
                    title: true,
                    slug: true,
                    publishedAt: true,
                  },
                },
              },
              orderBy: { updatedAt: "desc" },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const formatted = follows.map((f) => {
      const totalViews = f.author.stories.reduce((acc, s) => acc + (s.viewCount || 0), 0);
      const latestStory = f.author.stories[0] || null;
      const latestChapter = latestStory?.chapters?.[0] || null;
      const lastActivityTs = latestChapter?.publishedAt || latestStory?.updatedAt || null;
      const isRecent = Boolean(
        lastActivityTs && Date.now() - new Date(lastActivityTs).getTime() <= 7 * 24 * 60 * 60 * 1000
      );

      return {
        id: f.author.id,
        username: f.author.username,
        name: f.author.profile?.displayName || f.author.username,
        avatarUrl:
          f.author.profile?.avatarUrl ||
          "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
        bio: f.author.profile?.bio || "Story author on FicForge.",
        isVerified: f.author.isVerified,
        storiesCount: f.author._count.stories,
        followersCount: f.author._count.followers,
        totalViews,
        followedAt: f.createdAt.toISOString(),
        latestUpdate: latestStory
          ? {
              storyTitle: latestStory.title,
              storySlug: latestStory.slug,
              chapterNumber: latestChapter?.chapterNumber || null,
              chapterTitle: latestChapter?.title || null,
              chapterSlug: latestChapter?.slug || null,
              updatedAt: lastActivityTs ? new Date(lastActivityTs).toISOString() : null,
              isRecent,
            }
          : null,
      };
    });

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        following: formatted,
        followingIds: formatted.map((a) => a.id),
        followingUsernames: formatted.map((a) => a.username.toLowerCase()),
        followingCount: formatted.length,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error: any) {
    console.error("Follows GET error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to fetch followed authors." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureAuthorFollowTable();

    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Please sign in to follow authors." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "TOGGLE").toUpperCase();
    const authorIdParam = String(body.authorId || "").trim();
    const authorUsernameParam = String(body.authorUsername || "").trim();

    if (!authorIdParam && !authorUsernameParam) {
      return NextResponse.json(
        { success: false, message: "Author identifier is required." },
        { status: 400 }
      );
    }

    const targetAuthor = await prisma.user.findFirst({
      where: {
        OR: [
          ...(authorIdParam ? [{ id: authorIdParam }] : []),
          ...(authorUsernameParam
            ? [{ username: { equals: authorUsernameParam, mode: "insensitive" as const } }]
            : []),
        ],
      },
      include: { profile: true },
    });

    if (!targetAuthor) {
      return NextResponse.json(
        { success: false, message: "Author account not found." },
        { status: 404 }
      );
    }

    if (targetAuthor.id === session.id) {
      return NextResponse.json(
        { success: false, message: "You cannot follow your own profile." },
        { status: 400 }
      );
    }

    const existing = await prisma.authorFollow.findUnique({
      where: {
        followerId_authorId: {
          followerId: session.id,
          authorId: targetAuthor.id,
        },
      },
    });

    let isFollowing = Boolean(existing);

    if (action === "FOLLOW") {
      if (!existing) {
        await prisma.authorFollow.create({
          data: { followerId: session.id, authorId: targetAuthor.id },
        });
        await prisma.notification
          .create({
            data: {
              userId: targetAuthor.id,
              type: "SYSTEM",
              title: "👤 New Follower",
              message: `@${session.username} started following your author profile!`,
              actionTaken: "New Follower",
              isAppealable: false,
            },
          })
          .catch(() => {});
      }
      isFollowing = true;
    } else if (action === "UNFOLLOW") {
      if (existing) {
        await prisma.authorFollow.delete({
          where: { id: existing.id },
        });
      }
      isFollowing = false;
    } else {
      // TOGGLE
      if (existing) {
        await prisma.authorFollow.delete({ where: { id: existing.id } });
        isFollowing = false;
      } else {
        await prisma.authorFollow.create({
          data: { followerId: session.id, authorId: targetAuthor.id },
        });
        await prisma.notification
          .create({
            data: {
              userId: targetAuthor.id,
              type: "SYSTEM",
              title: "👤 New Follower",
              message: `@${session.username} started following your author profile!`,
              actionTaken: "New Follower",
              isAppealable: false,
            },
          })
          .catch(() => {});
        isFollowing = true;
      }
    }

    const [followersCount, followingCount] = await Promise.all([
      prisma.authorFollow.count({ where: { authorId: targetAuthor.id } }),
      prisma.authorFollow.count({ where: { followerId: session.id } }),
    ]);

    return NextResponse.json({
      success: true,
      isFollowing,
      followersCount,
      followingCount,
      author: {
        id: targetAuthor.id,
        username: targetAuthor.username,
        name: targetAuthor.profile?.displayName || targetAuthor.username,
      },
      message: isFollowing
        ? `Now following ${targetAuthor.profile?.displayName || `@${targetAuthor.username}`}!`
        : `Unfollowed ${targetAuthor.profile?.displayName || `@${targetAuthor.username}`}.`,
    });
  } catch (error: any) {
    console.error("Follows POST error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to update follow status." },
      { status: 500 }
    );
  }
}
