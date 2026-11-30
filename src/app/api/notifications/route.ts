import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { recordAuditLog } from "@/lib/auditLogger";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(request.url);
    const queryUserId = searchParams.get("userId");

    // Allow lookup via session id, or client passed userId if session matches or available
    const targetUserId = session?.id || queryUserId;

    if (!targetUserId) {
      return NextResponse.json({
        success: true,
        notifications: [],
        unreadCount: 0,
        message: "No active user session found.",
      });
    }

    // Resolve user by ID, email, or username to ensure 100% notification retrieval
    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [
          { id: targetUserId },
          { email: targetUserId },
          { username: targetUserId },
        ],
      },
      select: { id: true },
    });

    const finalUserId = dbUser?.id || targetUserId;

    const notifications = await prisma.notification.findMany({
      where: {
        OR: [
          { userId: finalUserId },
          { userId: targetUserId },
        ],
      },
      orderBy: { createdAt: "desc" },
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return NextResponse.json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (error: any) {
    console.error("Notifications API GET error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load notifications." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    const body = await request.json().catch(() => ({}));
    const { action, notificationId, userId, appealReason } = body;

    const targetUserId = session?.id || userId;

    if (!targetUserId) {
      return NextResponse.json(
        { success: false, message: "Unauthorized. Authentication required." },
        { status: 401 }
      );
    }

    // 1. MARK SPECIFIC NOTIFICATION AS READ
    if (action === "MARK_READ" && notificationId) {
      const updated = await prisma.notification.update({
        where: { id: notificationId },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true, notification: updated });
    }

    // 2. MARK ALL NOTIFICATIONS AS READ
    if (action === "MARK_ALL_READ") {
      await prisma.notification.updateMany({
        where: { userId: targetUserId, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true, message: "All notifications marked as read." });
    }

    // 3. SUBMIT FORMAL IN-APP APPEAL
    if (action === "SUBMIT_APPEAL" && notificationId) {
      if (!appealReason || appealReason.trim().length < 10) {
        return NextResponse.json(
          { success: false, message: "Please provide a detailed explanation (minimum 10 characters) for your appeal." },
          { status: 400 }
        );
      }

      const notice = await prisma.notification.findUnique({
        where: { id: notificationId },
        include: { user: true },
      });

      if (!notice) {
        return NextResponse.json({ success: false, message: "Notice not found." }, { status: 404 });
      }

      if (!notice.isAppealable || notice.type === "COMMENT_REMOVED" || notice.type === "COMMENT_MUTED" || notice.type === "COMMENT_UNMUTED") {
        return NextResponse.json(
          { success: false, message: "Comment conduct moderation decisions cannot be appealed to the DMCA Clearinghouse." },
          { status: 400 }
        );
      }

      // Update notification record
      const updatedNotice = await prisma.notification.update({
        where: { id: notificationId },
        data: {
          appealStatus: "PENDING",
          appealReason: appealReason.trim(),
          appealSubmittedAt: new Date(),
        },
      });

      // Automatically register in Admin Dispute & DMCA Clearinghouse queue (Tab 4.5)
      await prisma.takedownTicket.create({
        data: {
          claimantName: `Author Appeal: ${notice.user?.username || session?.username || "Author"}`,
          claimantEmail: notice.user?.email || session?.email || "author@ficforge.org",
          copyrightedWorkDescription: `Author Appeal against [${notice.actionTaken || "Moderation Action"}] on "${notice.storyTitle || "Story"}": ${appealReason.trim()}`,
          allegedInfringingUrls: notice.storySlug
            ? `https://ficforge.org/story/${notice.storySlug}`
            : "Account Content Enforcement",
          digitalSignature: notice.user?.username || session?.username || "Author Signature",
          status: "UNDER_REVIEW",
          moderatorNotes: `Policy Violated: ${notice.policyViolated || "N/A"}. Original Finding: ${notice.reason || "N/A"}. Submitted: ${new Date().toISOString()}`,
        },
      }).catch((e) => console.error("Could not replicate to TakedownTicket:", e));

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: targetUserId,
        moderatorName: notice.user?.username || session?.username || "Author",
        moderatorEmail: notice.user?.email || session?.email || "author@ficforge.org",
        actionType: "APPEAL_SUBMITTED",
        targetType: "STORY",
        targetId: notice.storyId || notice.id,
        targetTitle: notice.storyTitle || "Content Notice",
        details: `Author submitted formal in-app appeal against [${notice.actionTaken || "Moderation Action"}].`,
        reason: appealReason.trim(),
      });

      return NextResponse.json({
        success: true,
        message: "Your formal appeal has been successfully submitted and forwarded to the Trust & Safety review queue. Decisions are typically rendered within statutory guidelines.",
        notification: updatedNotice,
      });
    }

    return NextResponse.json({ success: false, message: "Invalid action." }, { status: 400 });
  } catch (error: any) {
    console.error("Notifications API POST error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to process request." },
      { status: 500 }
    );
  }
}
