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
    const readerRawId = session?.id || searchParams.get("currentUserId");

    let currentUserMuteStatus: {
      isMuted: boolean;
      isIndefinite?: boolean;
      mutedUntil: string;
      reason: string;
    } | null = null;

    if (readerRawId) {
      try {
        const reader = await prisma.user.findFirst({
          where: {
            OR: [{ id: readerRawId }, { username: readerRawId }, { email: readerRawId }],
          },
          select: { commentMutedUntil: true, commentMuteReason: true, commentMutedIndefinite: true },
        });
        if (reader?.commentMutedIndefinite) {
          currentUserMuteStatus = {
            isMuted: true,
            isIndefinite: true,
            mutedUntil: "INDEFINITE",
            reason: reader.commentMuteReason || "Indefinite Community Suspension (Super Admin Sign-Off)",
          };
        } else if (reader?.commentMutedUntil && reader.commentMutedUntil > new Date()) {
          currentUserMuteStatus = {
            isMuted: true,
            isIndefinite: false,
            mutedUntil: reader.commentMutedUntil.toISOString(),
            reason: reader.commentMuteReason || "Community Conduct Standards",
          };
        }
      } catch (err) {
        console.warn("Could not check reader mute status:", err);
      }
    }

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
    const { chapterSlug, storySlug, chapterId, content, isSpoiler, userId } = body;

    const authorId = session?.id || userId;
    if (!authorId) {
      return NextResponse.json(
        { success: false, message: "Authentication required to post a comment." },
        { status: 401 }
      );
    }

    // Tiered & Indefinite Comment Mute Enforcement: Check if user is currently restricted
    try {
      const authorUser = await prisma.user.findFirst({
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
