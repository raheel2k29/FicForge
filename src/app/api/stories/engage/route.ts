import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = String(searchParams.get("slug") || "").trim();
    if (!slug) {
      return NextResponse.json({ success: false, message: "Story slug is required." }, { status: 400 });
    }

    const story = await prisma.story.findUnique({
      where: { slug },
      select: {
        id: true,
        viewCount: true,
        likeCount: true,
        bookmarkCount: true,
      },
    });

    if (!story) {
      return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
    }

    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    let liked = false;
    let bookmarked = false;
    if (dbUser) {
      const [existingLike, existingBookmark] = await Promise.all([
        prisma.storyLike.findUnique({
          where: { userId_storyId: { userId: dbUser.id, storyId: story.id } },
          select: { id: true },
        }),
        prisma.bookmark.findUnique({
          where: { userId_storyId: { userId: dbUser.id, storyId: story.id } },
          select: { id: true },
        }),
      ]);
      liked = Boolean(existingLike);
      bookmarked = Boolean(existingBookmark);
    }

    return NextResponse.json({
      success: true,
      liked,
      bookmarked,
      likeCount: story.likeCount,
      viewCount: story.viewCount,
      bookmarkCount: story.bookmarkCount,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load engagement state." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").toUpperCase();
    const slug = String(body.slug || "").trim();

    if (!slug) {
      return NextResponse.json({ success: false, message: "Story slug is required." }, { status: 400 });
    }

    const story = await prisma.story.findUnique({
      where: { slug },
      select: { id: true, title: true, authorId: true, viewCount: true, likeCount: true },
    });

    if (!story) {
      return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
    }

    if (action === "RECORD_READ") {
      const updated = await prisma.story.update({
        where: { id: story.id },
        data: { viewCount: { increment: 1 } },
        select: { viewCount: true },
      });
      return NextResponse.json({
        success: true,
        viewCount: updated.viewCount,
      });
    }

    if (action === "TOGGLE_LIKE") {
      const session = await getServerSession();
      const dbUser = await resolveDbUser(session);
      if (!dbUser) {
        return NextResponse.json(
          { success: false, message: "Please sign in to like this story." },
          { status: 401 }
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.storyLike.findUnique({
          where: { userId_storyId: { userId: dbUser.id, storyId: story.id } },
        });

        if (existing) {
          await tx.storyLike.delete({ where: { id: existing.id } });
          const updated = await tx.story.update({
            where: { id: story.id },
            data: { likeCount: Math.max(0, story.likeCount - 1) },
            select: { likeCount: true },
          });
          return { liked: false, likeCount: updated.likeCount };
        } else {
          await tx.storyLike.create({
            data: { userId: dbUser.id, storyId: story.id },
          });
          const updated = await tx.story.update({
            where: { id: story.id },
            data: { likeCount: { increment: 1 } },
            select: { likeCount: true },
          });
          if (story.authorId !== dbUser.id) {
            await tx.notification
              .create({
                data: {
                  userId: story.authorId,
                  type: "SYSTEM",
                  title: `❤️ New Like on "${story.title}"`,
                  message: `@${dbUser.username} liked your story "${story.title}".`,
                  storyId: story.id,
                  storyTitle: story.title,
                  storySlug: slug,
                  actionTaken: "Story Liked",
                  isAppealable: false,
                },
              })
              .catch(() => {});
          }
          return { liked: true, likeCount: updated.likeCount };
        }
      });

      return NextResponse.json({
        success: true,
        liked: result.liked,
        likeCount: result.likeCount,
      });
    }

    return NextResponse.json({ success: false, message: "Unsupported action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to update story engagement." },
      { status: 500 }
    );
  }
}
