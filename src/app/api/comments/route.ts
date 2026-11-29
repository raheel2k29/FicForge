import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { recordAuditLog } from "@/lib/auditLogger";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get("tab");
    const chapterSlug = searchParams.get("chapterSlug");
    const storySlug = searchParams.get("storySlug");
    const chapterId = searchParams.get("chapterId");
    const filter = searchParams.get("filter") || "ALL";

    // 1. ADMIN / MODERATOR QUEUE
    if (tab === "moderation_queue") {
      const whereClause: any = {};
      if (filter === "FLAGGED") {
        whereClause.isFlagged = true;
      } else if (filter === "REMOVED") {
        whereClause.isRemoved = true;
      } else if (filter === "ACTIVE") {
        whereClause.isRemoved = false;
      }

      const comments = await prisma.comment.findMany({
        where: whereClause,
        include: {
          user: {
            include: { profile: true },
          },
          chapter: {
            include: {
              story: {
                select: {
                  id: true,
                  title: true,
                  slug: true,
                  classification: true,
                  rating: true,
                },
              },
            },
          },
        },
        orderBy: [
          { isFlagged: "desc" },
          { createdAt: "desc" },
        ],
        take: 150,
      });

      const totalCount = await prisma.comment.count();
      const flaggedCount = await prisma.comment.count({ where: { isFlagged: true } });
      const removedCount = await prisma.comment.count({ where: { isRemoved: true } });

      return NextResponse.json({
        success: true,
        comments,
        counts: {
          total: totalCount,
          flagged: flaggedCount,
          removed: removedCount,
          clean: Math.max(0, totalCount - flaggedCount - removedCount),
        },
      });
    }

    // 2. PUBLIC CHAPTER COMMENTS
    let targetChapterId = chapterId;

    if (!targetChapterId && chapterSlug && storySlug) {
      const chapter = await prisma.chapter.findFirst({
        where: {
          slug: chapterSlug,
          story: { slug: storySlug },
        },
        select: { id: true },
      });
      if (chapter) {
        targetChapterId = chapter.id;
      }
    }

    if (!targetChapterId) {
      return NextResponse.json({ success: true, comments: [] });
    }

    const session = await getServerSession();
    const isStaff = session?.role === "MODERATOR" || session?.role === "SUPER_ADMIN";

    const comments = await prisma.comment.findMany({
      where: { chapterId: targetChapterId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            role: true,
            profile: {
              select: {
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const formatted = comments.map((c) => {
      if (c.isRemoved && !isStaff) {
        return {
          id: c.id,
          userId: c.userId,
          user: {
            username: "moderated",
            displayName: "Community Member",
            avatarUrl: null,
            role: c.user?.role || "READER",
          },
          content: "[This comment was removed by moderation staff for violating community guidelines]",
          isSpoiler: false,
          isRemoved: true,
          removalReason: null,
          isFlagged: false,
          createdAt: c.createdAt,
        };
      }

      return {
        id: c.id,
        userId: c.userId,
        user: {
          username: c.user?.username || "reader",
          displayName: c.user?.profile?.displayName || `@${c.user?.username || "reader"}`,
          avatarUrl: c.user?.profile?.avatarUrl || null,
          role: c.user?.role || "READER",
        },
        content: c.content,
        isSpoiler: c.isSpoiler,
        isRemoved: c.isRemoved,
        removalReason: isStaff ? c.removalReason : null,
        isFlagged: c.isFlagged,
        createdAt: c.createdAt,
      };
    });

    return NextResponse.json({ success: true, comments: formatted });
  } catch (error: any) {
    console.error("Comments API GET error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load comments." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    const body = await request.json().catch(() => ({}));
    const { chapterSlug, storySlug, chapterId, content, isSpoiler, userId } = body;

    const authorId = session?.id || userId;
    if (!authorId) {
      return NextResponse.json(
        { success: false, message: "Authentication required to post a comment." },
        { status: 401 }
      );
    }

    if (!content || !content.trim()) {
      return NextResponse.json(
        { success: false, message: "Comment body cannot be empty." },
        { status: 400 }
      );
    }

    let targetChapterId = chapterId;
    if (!targetChapterId && chapterSlug && storySlug) {
      const chapter = await prisma.chapter.findFirst({
        where: {
          slug: chapterSlug,
          story: { slug: storySlug },
        },
        select: { id: true },
      });
      if (chapter) {
        targetChapterId = chapter.id;
      }
    }

    if (!targetChapterId) {
      return NextResponse.json(
        { success: false, message: "Target chapter not found in database." },
        { status: 404 }
      );
    }

    const newComment = await prisma.comment.create({
      data: {
        userId: authorId,
        chapterId: targetChapterId,
        content: content.trim(),
        isSpoiler: !!isSpoiler,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            role: true,
            profile: {
              select: {
                displayName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Comment published successfully.",
      comment: {
        id: newComment.id,
        userId: newComment.userId,
        user: {
          username: newComment.user?.username || "reader",
          displayName: newComment.user?.profile?.displayName || `@${newComment.user?.username || "reader"}`,
          avatarUrl: newComment.user?.profile?.avatarUrl || null,
          role: newComment.user?.role || "READER",
        },
        content: newComment.content,
        isSpoiler: newComment.isSpoiler,
        isRemoved: false,
        isFlagged: false,
        createdAt: newComment.createdAt,
      },
    });
  } catch (error: any) {
    console.error("Comments API POST error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to post comment." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession();
    const body = await request.json().catch(() => ({}));
    const { action, commentId, reason, moderatorName, moderatorEmail, moderatorId } = body;

    if (!commentId) {
      return NextResponse.json(
        { success: false, message: "Missing required commentId." },
        { status: 400 }
      );
    }

    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        user: true,
        chapter: {
          include: { story: true },
        },
      },
    });

    if (!comment) {
      return NextResponse.json(
        { success: false, message: "Comment not found." },
        { status: 404 }
      );
    }

    const modName = session?.name || moderatorName || "Staff Moderator";
    const modEmail = session?.email || moderatorEmail || "admin@ficforge.org";
    const modId = session?.id || moderatorId || "SYSTEM";

    // 1. ACTION: FLAG (User Report)
    if (action === "FLAG") {
      const flagReason = reason || "Inappropriate Content / Policy Violation";

      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: {
          isFlagged: true,
          flagReason,
          flaggedBy: session?.id || "ANONYMOUS",
        },
      });

      await recordAuditLog({
        moderatorId: session?.id || "COMMUNITY_USER",
        moderatorName: session?.name || "Community Reader Report",
        moderatorEmail: session?.email || "reader@ficforge.org",
        actionType: "COMMENT_FLAGGED",
        targetType: "COMMENT",
        targetId: comment.id,
        targetTitle: `Comment by @${comment.user?.username || "unknown"} on "${comment.chapter?.story?.title || "Story"}" Ch.${comment.chapter?.chapterNumber || "?"}`,
        details: `Reader reported chapter comment: "${comment.content.slice(0, 100)}..."`,
        reason: flagReason,
      });

      return NextResponse.json({
        success: true,
        message: "Thank you. This comment has been flagged and submitted to moderation staff for review.",
        comment: updated,
      });
    }

    // 2. ACTION: REMOVE (Moderator Action)
    if (action === "REMOVE") {
      const removalReason = reason || "Violates FicForge Community Guidelines";

      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: {
          isRemoved: true,
          removalReason,
          removedAt: new Date(),
          removedBy: modName,
          isFlagged: false, // cleared from active pending flag once moderated
        },
      });

      await recordAuditLog({
        moderatorId: modId,
        moderatorName: modName,
        moderatorEmail: modEmail,
        actionType: "COMMENT_REMOVED",
        targetType: "COMMENT",
        targetId: comment.id,
        targetTitle: `Comment by @${comment.user?.username || "unknown"} on "${comment.chapter?.story?.title || "Story"}" Ch.${comment.chapter?.chapterNumber || "?"}`,
        details: `Staff removed inappropriate chapter comment: "${comment.content.slice(0, 120)}..."`,
        reason: removalReason,
      });

      return NextResponse.json({
        success: true,
        message: `Comment removed and hidden from public chapter view. Reason: ${removalReason}`,
        comment: updated,
      });
    }

    // 3. ACTION: APPROVE / DISMISS_FLAG (Moderator Action)
    if (action === "APPROVE" || action === "DISMISS_FLAG") {
      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: {
          isFlagged: false,
          flagReason: null,
          flaggedBy: null,
        },
      });

      return NextResponse.json({
        success: true,
        message: "Flag dismissed. Comment marked as clean and approved.",
        comment: updated,
      });
    }

    // 4. ACTION: RESTORE (Moderator Action)
    if (action === "RESTORE") {
      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: {
          isRemoved: false,
          removalReason: null,
          removedAt: null,
          removedBy: null,
          isFlagged: false,
        },
      });

      await recordAuditLog({
        moderatorId: modId,
        moderatorName: modName,
        moderatorEmail: modEmail,
        actionType: "COMMENT_RESTORED",
        targetType: "COMMENT",
        targetId: comment.id,
        targetTitle: `Comment by @${comment.user?.username || "unknown"} on "${comment.chapter?.story?.title || "Story"}" Ch.${comment.chapter?.chapterNumber || "?"}`,
        details: `Moderator restored previously removed chapter comment.`,
        reason: reason || "False positive / moderation appeal approved",
      });

      return NextResponse.json({
        success: true,
        message: "Comment successfully restored to chapter discussion.",
        comment: updated,
      });
    }

    return NextResponse.json(
      { success: false, message: `Unsupported action "${action}".` },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("Comments API PATCH error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to update comment." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(request.url);
    const commentId = searchParams.get("commentId");

    if (!commentId) {
      return NextResponse.json(
        { success: false, message: "Missing required commentId." },
        { status: 400 }
      );
    }

    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        user: true,
        chapter: { include: { story: true } },
      },
    });

    if (!comment) {
      return NextResponse.json(
        { success: false, message: "Comment not found." },
        { status: 404 }
      );
    }

    await prisma.comment.delete({ where: { id: commentId } });

    await recordAuditLog({
      moderatorId: session?.id || "ADMIN",
      moderatorName: session?.name || "Staff Admin",
      moderatorEmail: session?.email || "admin@ficforge.org",
      actionType: "COMMENT_REMOVED",
      targetType: "COMMENT",
      targetId: comment.id,
      targetTitle: `Purged Comment by @${comment.user?.username || "unknown"}`,
      details: `Comment permanently purged from database: "${comment.content.slice(0, 100)}..."`,
      reason: "Permanent admin purge",
    });

    return NextResponse.json({
      success: true,
      message: "Comment permanently purged from database.",
    });
  } catch (error: any) {
    console.error("Comments API DELETE error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to delete comment." },
      { status: 500 }
    );
  }
}
