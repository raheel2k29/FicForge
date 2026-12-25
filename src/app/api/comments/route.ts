import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { recordAuditLog } from "@/lib/auditLogger";
import { ACHIEVEMENT_BADGES } from "@/lib/badges";
import { sendFicForgeEmail } from "@/lib/mailer";
import { commentActivityTemplate } from "@/lib/emailTemplates";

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
    const readerRawId = session?.id || searchParams.get("currentUserId");

    let currentUserMuteStatus: {
      isMuted: boolean;
      isIndefinite?: boolean;
      mutedUntil: string;
      reason: string;
    } | null = null;
    let currentUserId: string | null = null;

    if (readerRawId) {
      try {
        const reader = await prisma.user.findFirst({
          where: {
            OR: [{ id: readerRawId }, { username: readerRawId }, { email: readerRawId }],
          },
          select: { id: true, commentMutedUntil: true, commentMuteReason: true, commentMutedIndefinite: true },
        });
        if (reader) {
          currentUserId = reader.id;
          if (reader.commentMutedIndefinite) {
            currentUserMuteStatus = {
              isMuted: true,
              isIndefinite: true,
              mutedUntil: "INDEFINITE",
              reason: reader.commentMuteReason || "Indefinite Community Suspension (Super Admin Sign-Off)",
            };
          } else if (reader.commentMutedUntil && reader.commentMutedUntil > new Date()) {
            currentUserMuteStatus = {
              isMuted: true,
              isIndefinite: false,
              mutedUntil: reader.commentMutedUntil.toISOString(),
              reason: reader.commentMuteReason || "Community Conduct Standards",
            };
          }
        }
      } catch (err) {
        console.warn("Could not check reader mute status:", err);
      }
    }

    const comments = await prisma.comment.findMany({
      where: {
        chapterId: targetChapterId,
        parentId: null, // Root top-level comments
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
                showcasedBadgeIds: true,
              },
            },
          },
        },
        likes: currentUserId
          ? {
              where: { userId: currentUserId },
              select: { id: true },
            }
          : false,
        replies: {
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
                    showcasedBadgeIds: true,
                  },
                },
              },
            },
            likes: currentUserId
              ? {
                  where: { userId: currentUserId },
                  select: { id: true },
                }
              : false,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const formatComment = (c: any): any => {
      const isLiked = Array.isArray(c.likes) && c.likes.length > 0;
      const likesCount = typeof c.likesCount === "number" ? Math.max(0, c.likesCount) : 0;

      if (c.isRemoved && !isStaff) {
        return {
          id: c.id,
          userId: c.userId,
          parentId: c.parentId || null,
          user: {
            username: "moderated",
            displayName: "Community Member",
            avatarUrl: null,
            role: c.user?.role || "READER",
          },
          content: "[This comment was removed by moderation staff for violating community guidelines]",
          gifUrl: null,
          isSpoiler: false,
          isRemoved: true,
          removalReason: null,
          isFlagged: false,
          likesCount,
          isLiked,
          createdAt: c.createdAt,
          replies: Array.isArray(c.replies) ? c.replies.map(formatComment) : [],
        };
      }

      const showcasedIds: string[] = Array.isArray(c.user?.profile?.showcasedBadgeIds)
        ? c.user.profile.showcasedBadgeIds.slice(0, 3)
        : [];
      const showcasedBadges = showcasedIds
        .map((id) => ACHIEVEMENT_BADGES.find((b) => b.id === id))
        .filter((b): b is NonNullable<typeof b> => Boolean(b))
        .map((b) => ({
          id: b.id,
          number: b.number,
          name: b.name,
          rarity: b.rarity,
          requirement: b.requirement,
          assetUrl: b.assetUrl,
        }));

      return {
        id: c.id,
        userId: c.userId,
        parentId: c.parentId || null,
        user: {
          username: c.user?.username || "reader",
          displayName: c.user?.profile?.displayName || `@${c.user?.username || "reader"}`,
          avatarUrl: c.user?.profile?.avatarUrl || null,
          role: c.user?.role || "READER",
          showcasedBadges,
        },
        content: c.content,
        gifUrl: c.gifUrl || null,
        isSpoiler: c.isSpoiler,
        isRemoved: c.isRemoved,
        removalReason: isStaff ? c.removalReason : null,
        isFlagged: c.isFlagged,
        likesCount,
        isLiked,
        createdAt: c.createdAt,
        replies: Array.isArray(c.replies) ? c.replies.map(formatComment) : [],
      };
    };

    const formatted = comments.map(formatComment);

    return NextResponse.json({ success: true, comments: formatted, currentUserMuteStatus });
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
    const { action, commentId, chapterSlug, storySlug, chapterId, content, isSpoiler, userId, parentId, gifUrl } = body;

    // ==========================================
    // ACTION: TOGGLE_LIKE (Like / Reaction)
    // ==========================================
    if (action === "TOGGLE_LIKE") {
      const targetCommentId = commentId || body.targetCommentId;
      if (!targetCommentId) {
        return NextResponse.json({ success: false, message: "Missing required commentId." }, { status: 400 });
      }

      const readerRawId = session?.id || userId;
      if (!readerRawId) {
        return NextResponse.json(
          { success: false, message: "Authentication required to react to comments." },
          { status: 401 }
        );
      }

      const readerUser = await prisma.user.findFirst({
        where: { OR: [{ id: readerRawId }, { username: readerRawId }, { email: readerRawId }] },
        select: { id: true },
      });
      if (!readerUser) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const existingLike = await prisma.commentLike.findUnique({
        where: {
          commentId_userId: {
            commentId: targetCommentId,
            userId: readerUser.id,
          },
        },
      });

      if (existingLike) {
        await prisma.commentLike.delete({
          where: { id: existingLike.id },
        });
        const updated = await prisma.comment.update({
          where: { id: targetCommentId },
          data: { likesCount: { decrement: 1 } },
          select: { id: true, likesCount: true },
        });
        return NextResponse.json({
          success: true,
          liked: false,
          likesCount: Math.max(0, updated.likesCount),
        });
      } else {
        await prisma.commentLike.create({
          data: {
            commentId: targetCommentId,
            userId: readerUser.id,
          },
        });
        const updated = await prisma.comment.update({
          where: { id: targetCommentId },
          data: { likesCount: { increment: 1 } },
          select: { id: true, likesCount: true },
        });
        return NextResponse.json({
          success: true,
          liked: true,
          likesCount: Math.max(1, updated.likesCount),
        });
      }
    }

    const authorId = session?.id || userId;
    if (!authorId) {
      return NextResponse.json(
        { success: false, message: "Authentication required to post a comment." },
        { status: 401 }
      );
    }

    // Tiered & Indefinite Comment Mute Enforcement: Check if user is currently restricted
    let authorUser: any = null;
    try {
      authorUser = await prisma.user.findFirst({
        where: {
          OR: [{ id: authorId }, { email: authorId }, { username: authorId }],
        },
        select: {
          id: true,
          username: true,
          commentMutedUntil: true,
          commentMuteReason: true,
          commentMutedIndefinite: true,
        },
      });

      if (authorUser?.commentMutedIndefinite) {
        return NextResponse.json(
          {
            success: false,
            isMuted: true,
            isIndefinite: true,
            reason: authorUser.commentMuteReason || "Indefinite Community Suspension (Super Admin Sign-Off)",
            message: `Your commenting privileges have been indefinitely suspended by platform administration. Reason: ${authorUser.commentMuteReason || "Persistent Violation of Community Conduct Standards"}.`,
          },
          { status: 403 }
        );
      }

      if (authorUser && authorUser.commentMutedUntil) {
        const now = new Date();
        if (authorUser.commentMutedUntil > now) {
          const msRemaining = authorUser.commentMutedUntil.getTime() - now.getTime();
          const hoursRemaining = Math.ceil(msRemaining / (1000 * 60 * 60));
          const daysRemaining = Math.floor(hoursRemaining / 24);
          const durationText =
            daysRemaining > 0
              ? `${daysRemaining} day${daysRemaining > 1 ? "s" : ""} and ${hoursRemaining % 24} hour${hoursRemaining % 24 !== 1 ? "s" : ""}`
              : `${hoursRemaining} hour${hoursRemaining > 1 ? "s" : ""}`;

          const expiryFormatted = authorUser.commentMutedUntil.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          });

          return NextResponse.json(
            {
              success: false,
              isMuted: true,
              mutedUntil: authorUser.commentMutedUntil.toISOString(),
              reason: authorUser.commentMuteReason || "Community Conduct Standards",
              message: `Your commenting privileges are temporarily suspended for another ${durationText} (until ${expiryFormatted}). Reason: ${authorUser.commentMuteReason || "Violation of Community Guidelines"}.`,
            },
            { status: 403 }
          );
        }
      }
    } catch (muteCheckErr) {
      console.warn("Mute check warning:", muteCheckErr);
    }

    const cleanContent = (content || "").trim();
    const cleanGifUrl = typeof gifUrl === "string" && gifUrl.trim() ? gifUrl.trim() : null;

    if (!cleanContent && !cleanGifUrl) {
      return NextResponse.json(
        { success: false, message: "Comment must have text or a GIF." },
        { status: 400 }
      );
    }

    let targetChapterId = chapterId;

    // Verify parent comment if replying
    if (parentId) {
      const parentComment = await prisma.comment.findUnique({
        where: { id: parentId },
        select: { id: true, chapterId: true },
      });
      if (!parentComment) {
        return NextResponse.json(
          { success: false, message: "The comment you are replying to no longer exists." },
          { status: 404 }
        );
      }
      if (!targetChapterId) {
        targetChapterId = parentComment.chapterId;
      }
    }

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

    const effectiveUserId = authorUser?.id || authorId;

    const newComment = await prisma.comment.create({
      data: {
        userId: effectiveUserId,
        chapterId: targetChapterId,
        parentId: parentId || null,
        content: cleanContent || "",
        gifUrl: cleanGifUrl,
        isSpoiler: !!isSpoiler,
      },
      include: {
        chapter: {
          select: {
            slug: true,
            story: {
              select: {
                title: true,
                slug: true,
                author: { select: { id: true, email: true } },
              },
            },
          },
        },
        parent: {
          select: {
            user: { select: { id: true, email: true } },
          },
        },
        user: {
          select: {
            id: true,
            username: true,
            role: true,
            profile: {
              select: {
                displayName: true,
                avatarUrl: true,
                showcasedBadgeIds: true,
              },
            },
          },
        },
      },
    });

    // Dispatch in-app & email notification for reply or story comment (non-blocking)
    const actorName =
      newComment.user?.profile?.displayName || `@${newComment.user?.username || "reader"}`;
    const storyInfo = newComment.chapter?.story;

    recordAuditLog({
      moderatorId: effectiveUserId,
      moderatorName: newComment.user?.username || "reader",
      moderatorEmail: session?.email || "reader@ficforge.org",
      actionType: "COMMENT_POSTED" as any,
      targetType: "COMMENT",
      targetId: newComment.id,
      targetTitle: storyInfo?.title || "Chapter Comment",
      details: `${actorName} posted a ${parentId ? "reply" : "comment"}: "${(cleanContent || "[GIF]").slice(0, 120)}"`,
    }).catch(() => {});
    if (storyInfo) {
      if (parentId && newComment.parent?.user && newComment.parent.user.id !== effectiveUserId) {
        prisma.notification
          .create({
            data: {
              userId: newComment.parent.user.id,
              type: "SYSTEM",
              title: `💬 New Reply on "${storyInfo.title}"`,
              message: `${actorName} replied to your comment: "${(cleanContent || "[GIF Reply]").slice(0, 120)}"`,
              storyTitle: storyInfo.title,
              storySlug: storyInfo.slug,
              actionTaken: "Comment Reply",
              isAppealable: false,
            },
          })
          .catch(() => {});

        const tpl = commentActivityTemplate({
          kind: "REPLY",
          actorName,
          storyTitle: storyInfo.title,
          storySlug: storyInfo.slug,
          chapterSlug: newComment.chapter.slug,
          snippet: cleanContent || "[GIF Reply]",
        });
        sendFicForgeEmail({
          to: newComment.parent.user.email,
          subject: tpl.subject,
          html: tpl.html,
          text: tpl.text,
          sender: "SUPPORT",
          category: "READER",
          templateKey: "COMMENT_REPLY",
          userId: newComment.parent.user.id,
          preferenceKey: "notifyCommentsAndReplies",
          idempotencyKey: `comment-reply:${newComment.id}`,
        }).catch(() => {});
      } else if (!parentId && storyInfo.author && storyInfo.author.id !== effectiveUserId) {
        prisma.notification
          .create({
            data: {
              userId: storyInfo.author.id,
              type: "SYSTEM",
              title: `💬 New Comment on "${storyInfo.title}"`,
              message: `${actorName} commented: "${(cleanContent || "[GIF Comment]").slice(0, 120)}"`,
              storyTitle: storyInfo.title,
              storySlug: storyInfo.slug,
              actionTaken: "Story Comment",
              isAppealable: false,
            },
          })
          .catch(() => {});

        const tpl = commentActivityTemplate({
          kind: "STORY_COMMENT",
          actorName,
          storyTitle: storyInfo.title,
          storySlug: storyInfo.slug,
          chapterSlug: newComment.chapter.slug,
          snippet: cleanContent || "[GIF Comment]",
        });
        sendFicForgeEmail({
          to: storyInfo.author.email,
          subject: tpl.subject,
          html: tpl.html,
          text: tpl.text,
          sender: "SUPPORT",
          category: "CREATOR",
          templateKey: "STORY_NEW_COMMENT",
          userId: storyInfo.author.id,
          preferenceKey: "notifyCommentsAndReplies",
          idempotencyKey: `story-comment:${newComment.id}`,
        }).catch(() => {});
      }
    }

    return NextResponse.json({
      success: true,
      message: parentId ? "Reply published successfully." : "Comment published successfully.",
      comment: {
        id: newComment.id,
        userId: newComment.userId,
        parentId: newComment.parentId || null,
        user: {
          username: newComment.user?.username || "reader",
          displayName: newComment.user?.profile?.displayName || `@${newComment.user?.username || "reader"}`,
          avatarUrl: newComment.user?.profile?.avatarUrl || null,
          role: newComment.user?.role || "READER",
        },
        content: newComment.content,
        gifUrl: newComment.gifUrl || null,
        isSpoiler: newComment.isSpoiler,
        isRemoved: false,
        isFlagged: false,
        likesCount: 0,
        isLiked: false,
        replies: [],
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

    // ==========================================
    // ACTION: TOGGLE_LIKE (Reaction)
    // ==========================================
    if (action === "TOGGLE_LIKE" || action === "LIKE") {
      const readerRawId = session?.id || body.userId;
      if (!readerRawId) {
        return NextResponse.json(
          { success: false, message: "Authentication required to react to comments." },
          { status: 401 }
        );
      }

      const readerUser = await prisma.user.findFirst({
        where: { OR: [{ id: readerRawId }, { username: readerRawId }, { email: readerRawId }] },
        select: { id: true },
      });
      if (!readerUser) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const existingLike = await prisma.commentLike.findUnique({
        where: {
          commentId_userId: {
            commentId,
            userId: readerUser.id,
          },
        },
      });

      if (existingLike) {
        await prisma.commentLike.delete({
          where: { id: existingLike.id },
        });
        const updated = await prisma.comment.update({
          where: { id: commentId },
          data: { likesCount: { decrement: 1 } },
          select: { id: true, likesCount: true },
        });
        return NextResponse.json({
          success: true,
          liked: false,
          likesCount: Math.max(0, updated.likesCount),
        });
      } else {
        await prisma.commentLike.create({
          data: {
            commentId,
            userId: readerUser.id,
          },
        });
        const updated = await prisma.comment.update({
          where: { id: commentId },
          data: { likesCount: { increment: 1 } },
          select: { id: true, likesCount: true },
        });
        return NextResponse.json({
          success: true,
          liked: true,
          likesCount: Math.max(1, updated.likesCount),
        });
      }
    }

    const modName = session?.name || moderatorName || "Staff Moderator";
    const modEmail = session?.email || moderatorEmail || "admin@ficforge.org";
    const modId = session?.id || moderatorId || "SYSTEM";

    // 1. ACTION: FLAG (User Report)
    if (action === "FLAG") {
      if (comment.isRemoved) {
        return NextResponse.json(
          { success: false, message: "This comment has already been removed by moderation staff." },
          { status: 400 }
        );
      }

      const flagReason = reason || "Inappropriate Content / Policy Violation";
      const reporterRawId = session?.id || body.reporterUserId;

      let reporterDbUser = null;
      if (reporterRawId) {
        reporterDbUser = await prisma.user.findFirst({
          where: {
            OR: [{ id: reporterRawId }, { email: reporterRawId }, { username: reporterRawId }],
          },
        });
      }

      // Hard-lock: User cannot report their own comment
      const reporterId = reporterDbUser?.id || reporterRawId;
      const isSelfReport =
        (reporterId && comment.userId && reporterId === comment.userId) ||
        (reporterDbUser?.username && comment.user?.username && reporterDbUser.username.toLowerCase() === comment.user.username.toLowerCase()) ||
        (reporterDbUser?.email && comment.user?.email && reporterDbUser.email.toLowerCase() === comment.user.email.toLowerCase());

      if (isSelfReport) {
        return NextResponse.json(
          { success: false, message: "You cannot report your own comment." },
          { status: 400 }
        );
      }

      const reporterIdToSave = reporterDbUser?.id || reporterRawId || "ANONYMOUS";

      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: {
          isFlagged: true,
          flagReason,
          flaggedBy: reporterIdToSave,
        },
      });

      const storyTitle = comment.chapter?.story?.title || "Story";
      const storySlug = comment.chapter?.story?.slug || "";
      const chapterNumber = comment.chapter?.chapterNumber || 1;

      // Notify the reporter that their report was received and is pending review
      if (reporterDbUser) {
        try {
          await prisma.notification.create({
            data: {
              userId: reporterDbUser.id,
              type: "REPORT_SUBMITTED",
              title: "Report Received: Under Staff Review",
              message: `Thank you for reporting inappropriate content on "${storyTitle}" (Chapter ${chapterNumber}). Your report has been submitted to the FicForge Trust & Safety queue. Status: Pending Staff Review.`,
              storyTitle,
              storySlug,
              policyViolated: flagReason,
              actionTaken: "Report Pending Review",
              reason: flagReason,
              isAppealable: false,
            },
          });
        } catch (notifErr) {
          console.error("Failed to create reporter acknowledgement notification:", notifErr);
        }
      }

      await recordAuditLog({
        moderatorId: session?.id || reporterDbUser?.id || "COMMUNITY_USER",
        moderatorName: session?.name || reporterDbUser?.username || "Community Reader Report",
        moderatorEmail: session?.email || reporterDbUser?.email || "reader@ficforge.org",
        actionType: "COMMENT_FLAGGED",
        targetType: "COMMENT",
        targetId: comment.id,
        targetTitle: `Comment by @${comment.user?.username || "unknown"} on "${storyTitle}" Ch.${chapterNumber}`,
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
      const storyTitle = comment.chapter?.story?.title || "Story";
      const storySlug = comment.chapter?.story?.slug || "";
      const chapterNumber = comment.chapter?.chapterNumber || 1;
      const reporterRawId = comment.flaggedBy;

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

      // 1. NOTIFY COMMENT AUTHOR: Their comment was removed for violating community guidelines
      if (comment.userId) {
        try {
          await prisma.notification.create({
            data: {
              userId: comment.userId,
              type: "COMMENT_REMOVED",
              title: "Official Community Notice: Your Comment Was Removed",
              message: `Your comment on "${storyTitle}" (Chapter ${chapterNumber}) was removed by moderation staff for violating community safety guidelines. Reason: ${removalReason}.`,
              storyTitle,
              storySlug,
              policyViolated: removalReason,
              actionTaken: "Comment Removed from Chapter Discussion",
              reason: removalReason,
              isAppealable: false,
            },
          });
        } catch (notifErr) {
          console.error("Failed to create author comment removal notification:", notifErr);
        }
      }

      // 2. NOTIFY REPORTER: Their report was reviewed and action was taken (comment removed)
      if (reporterRawId && reporterRawId !== "ANONYMOUS" && reporterRawId !== comment.userId) {
        try {
          const reporterDbUser = await prisma.user.findFirst({
            where: {
              OR: [{ id: reporterRawId }, { email: reporterRawId }, { username: reporterRawId }],
            },
          });
          if (reporterDbUser) {
            await prisma.notification.create({
              data: {
                userId: reporterDbUser.id,
                type: "REPORT_ACTIONED",
                title: "Report Resolution: Content Removed",
                message: `Your report regarding an inappropriate comment on "${storyTitle}" (Chapter ${chapterNumber}) has been reviewed by staff. The reported content has been removed for violating community guidelines (${removalReason}). Thank you for helping keep FicForge safe!`,
                storyTitle,
                storySlug,
                policyViolated: removalReason,
                actionTaken: "Report Upheld & Content Removed",
                reason: `Staff Finding: ${removalReason}`,
                isAppealable: false,
              },
            });
          }
        } catch (notifErr) {
          console.error("Failed to create reporter resolution notification:", notifErr);
        }
      }

      await recordAuditLog({
        moderatorId: modId,
        moderatorName: modName,
        moderatorEmail: modEmail,
        actionType: "COMMENT_REMOVED",
        targetType: "COMMENT",
        targetId: comment.id,
        targetTitle: `Comment by @${comment.user?.username || "unknown"} on "${storyTitle}" Ch.${chapterNumber}`,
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
      const storyTitle = comment.chapter?.story?.title || "Story";
      const storySlug = comment.chapter?.story?.slug || "";
      const chapterNumber = comment.chapter?.chapterNumber || 1;
      const reporterRawId = comment.flaggedBy;

      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: {
          isFlagged: false,
          flagReason: null,
          flaggedBy: null,
        },
      });

      // NOTIFY REPORTER: Their report was reviewed and dismissed
      if (reporterRawId && reporterRawId !== "ANONYMOUS") {
        try {
          const reporterDbUser = await prisma.user.findFirst({
            where: {
              OR: [{ id: reporterRawId }, { email: reporterRawId }, { username: reporterRawId }],
            },
          });
          if (reporterDbUser) {
            await prisma.notification.create({
              data: {
                userId: reporterDbUser.id,
                type: "REPORT_DISMISSED",
                title: "Report Resolution: Report Dismissed",
                message: `Your report regarding a comment on "${storyTitle}" (Chapter ${chapterNumber}) was reviewed by moderation staff. After investigation, the team determined that the content does not violate our community standards at this time.`,
                storyTitle,
                storySlug,
                policyViolated: comment.flagReason || "General Community Standards",
                actionTaken: "Report Dismissed / Content Approved",
                reason: "No policy violation found upon staff inspection.",
                isAppealable: false,
              },
            });
          }
        } catch (notifErr) {
          console.error("Failed to create reporter dismissal notification:", notifErr);
        }
      }

      return NextResponse.json({
        success: true,
        message: "Flag dismissed. Comment marked as clean and approved.",
        comment: updated,
      });
    }

    // 4. ACTION: RESTORE (Moderator Action)
    if (action === "RESTORE") {
      const storyTitle = comment.chapter?.story?.title || "Story";
      const storySlug = comment.chapter?.story?.slug || "";
      const chapterNumber = comment.chapter?.chapterNumber || 1;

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

      // Notify comment author that their comment was restored
      if (comment.userId) {
        try {
          await prisma.notification.create({
            data: {
              userId: comment.userId,
              type: "SYSTEM",
              title: "Comment Restored",
              message: `Your comment on "${storyTitle}" (Chapter ${chapterNumber}) has been restored to chapter discussion following moderation review.`,
              storyTitle,
              storySlug,
              actionTaken: "Comment Restored",
              reason: reason || "Moderation review completed / Appeal approved",
              isAppealable: false,
            },
          });
        } catch (notifErr) {
          console.error("Failed to create comment restore notification:", notifErr);
        }
      }

      await recordAuditLog({
        moderatorId: modId,
        moderatorName: modName,
        moderatorEmail: modEmail,
        actionType: "COMMENT_RESTORED",
        targetType: "COMMENT",
        targetId: comment.id,
        targetTitle: `Comment by @${comment.user?.username || "unknown"} on "${storyTitle}" Ch.${chapterNumber}`,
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
