import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession, isStaffRole } from "@/lib/session";
import { recordAuditLog } from "@/lib/auditLogger";
import { createPayPalPayoutBatch, isPayPalConfigured, getPayPalMode } from "@/lib/paypal";
import { MIN_PAYOUT_THRESHOLD_USD, getMembershipPlanByTier } from "@/lib/commerce";
import { ensureStoryPaidColumns, isStoryPaidEligible } from "@/lib/storyPaidHelper";
import { ensureSparksWallet, grantMonthlyChapterPasses } from "@/lib/walletHelper";

async function authorizeStaffRequest() {
  const session = await getServerSession();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { success: false, message: "Authentication required. Please sign in at /admin/login." },
        { status: 401 }
      ),
    };
  }

  if (!isStaffRole(session.role)) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { success: false, message: "Forbidden: Administrator or Moderator privileges required." },
        { status: 403 }
      ),
    };
  }

  // Re-verify staff role & suspension status directly in Neon PostgreSQL
  const dbStaff = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, role: true, suspendedUntil: true },
  });

  if (dbStaff) {
    if (!isStaffRole(dbStaff.role)) {
      return {
        session: null,
        errorResponse: NextResponse.json(
          { success: false, message: "Forbidden: Staff role revoked." },
          { status: 403 }
        ),
      };
    }
    if (dbStaff.suspendedUntil && dbStaff.suspendedUntil > new Date()) {
      return {
        session: null,
        errorResponse: NextResponse.json(
          { success: false, message: "Forbidden: Staff account is suspended." },
          { status: 403 }
        ),
      };
    }
  }

  return { session, errorResponse: null };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeStaffRequest();
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.session;

    const { searchParams } = new URL(request.url);
    const tab = searchParams.get("tab") || "overview";
    const slug = searchParams.get("slug");

    // 1. DEEP CHAPTER & TAG INSPECTION
    if (tab === "chapters" && slug) {
      const story = await prisma.story.findUnique({
        where: { slug },
        include: {
          author: { include: { profile: true } },
          chapters: { orderBy: { chapterNumber: "asc" } },
          tags: { include: { tag: true } },
        },
      });

      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      const dbWarnings = story.tags?.filter((st) => st.tag.type === "WARNING").map((st) => st.tag.name) || [];
      const dbPairings = story.tags?.filter((st) => st.tag.type === "RELATIONSHIP").map((st) => st.tag.name) || [];
      const dbCharacters = story.tags?.filter((st) => st.tag.type === "CHARACTER").map((st) => st.tag.name) || [];
      const dbGeneral = story.tags?.filter((st) => st.tag.type === "GENERAL").map((st) => st.tag.name) || [];

      const tags =
        story.tags && story.tags.length > 0
          ? {
              warnings: dbWarnings,
              pairings: dbPairings,
              characters: dbCharacters,
              general: dbGeneral,
            }
          : {
              warnings: (story.isExplicit18Plus || story.rating === "EXPLICIT") ? ["Explicit Content"] : [],
              pairings: [],
              characters: [],
              general: ["Serialized", "Popular"],
            };

      return NextResponse.json({
        success: true,
        story: {
          id: story.id,
          title: story.title,
          slug: story.slug,
          classification: story.classification,
          rating: story.rating,
          status: story.status,
          tags,
          author: {
            name: story.author.profile?.displayName || story.author.username,
            username: story.author.username,
            email: story.author.email,
          },
          chapters: story.chapters.map((ch) => ({
            id: ch.id,
            number: ch.chapterNumber,
            title: ch.title,
            slug: ch.slug,
            wordCount: ch.wordCount,
            isPublished: ch.isPublished,
            scheduledPublishAt: ch.scheduledPublishAt,
            topAuthorNote: ch.topAuthorNote,
            bottomAuthorNote: ch.bottomAuthorNote,
            content: ch.content,
          })),
        },
      });
    }

    // 2. USER ROSTER DIRECTORY
    if (tab === "users") {
      const users = await prisma.user.findMany({
        include: {
          profile: true,
          membership: true,
          _count: { select: { stories: true, warningsReceived: true } },
          wallet: true,
          warningsReceived: {
            include: {
              issuedBy: {
                select: {
                  id: true,
                  username: true,
                  role: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      const formatted = users.map((u) => ({
        id: u.id,
        name: u.profile?.displayName || u.username,
        username: u.username,
        email: u.email,
        role: (u.role === "READER" || u.role === "CREATOR") ? "USER" : u.role,
        isVerified: u.isVerified,
        avatarUrl: u.profile?.avatarUrl || "/images/default-avatar.svg",
        storyCount: u._count?.stories || 0,
        sparksBalance: (u.wallet?.purchasedSparks || 0) + (u.wallet?.bonusSparks || 0),
        membershipTier: u.membership?.status === "ACTIVE" ? u.membership.tier : "FREE",
        membershipStatus: u.membership?.status || "INACTIVE",
        membershipPeriodEnd: u.membership?.currentPeriodEnd?.toISOString() || null,
        commentMutedUntil: u.commentMutedUntil?.toISOString() || null,
        commentMuteReason: u.commentMuteReason || null,
        commentMutedIndefinite: Boolean(u.commentMutedIndefinite),
        indefiniteMuteApprovedBy: u.indefiniteMuteApprovedBy || null,
        isCommentMuted: Boolean(u.commentMutedIndefinite || (u.commentMutedUntil && u.commentMutedUntil > new Date())),
        suspendedUntil: u.suspendedUntil?.toISOString() || null,
        suspensionReason: u.suspensionReason || null,
        isSuspended: Boolean(u.suspendedUntil && u.suspendedUntil > new Date()),
        warningsCount: u.warningsReceived?.length || 0,
        warnings: (u.warningsReceived || []).map((w) => ({
          id: w.id,
          category: w.category,
          reason: w.reason,
          policyRef: w.policyRef,
          issuedBy: w.issuedBy?.username || "Staff Moderator",
          createdAt: w.createdAt.toISOString(),
        })),
        createdAt: u.createdAt.toISOString(),
      }));

      return NextResponse.json({ success: true, users: formatted });
    }

    // 2.1 SPECIFIC USER WARNINGS & MODERATION HISTORY
    if (tab === "user_warnings") {
      const targetUserId = searchParams.get("userId") || searchParams.get("targetUserId");
      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target userId required." }, { status: 400 });
      }

      const warnings = await prisma.userWarning.findMany({
        where: {
          OR: [{ userId: targetUserId }, { user: { username: targetUserId } }],
        },
        include: {
          issuedBy: {
            select: { id: true, username: true, role: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return NextResponse.json({
        success: true,
        warnings: warnings.map((w) => ({
          id: w.id,
          category: w.category,
          reason: w.reason,
          policyRef: w.policyRef,
          issuedBy: w.issuedBy?.username || "Staff Moderator",
          createdAt: w.createdAt.toISOString(),
        })),
        count: warnings.length,
      });
    }

    // 2.5 INDEFINITE COMMENT MUTE SUPER ADMIN QUEUE
    if (tab === "indefinite_mutes") {
      const requests = await prisma.indefiniteMuteRequest.findMany({
        include: {
          targetUser: {
            select: {
              id: true,
              username: true,
              email: true,
              role: true,
              commentMutedIndefinite: true,
              commentMuteReason: true,
              profile: {
                select: { displayName: true, avatarUrl: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });
      const pendingCount = await prisma.indefiniteMuteRequest.count({ where: { status: "PENDING" } });
      return NextResponse.json({ success: true, requests, pendingCount });
    }

    // 3. COMPLIANCE & DMCA TICKETS
    if (tab === "compliance") {
      let tickets = await prisma.takedownTicket.findMany({
        orderBy: { createdAt: "desc" },
      });

      // Provide baseline initial tickets if DB is fresh
      if (tickets.length === 0) {
        tickets = [
          {
            id: "dmca-sample-01",
            claimantName: "Apex Entertainment Legal",
            claimantEmail: "legal@apexmedia.org",
            copyrightedWorkDescription: "Unauthorized adaptation of Chapter 4 of 'The Chronicles of Elidon'",
            allegedInfringingUrls: "https://ficforge.org/story/the-ember-archive/chapter-4",
            digitalSignature: "A. Sterling, Esq.",
            status: "OPEN" as any,
            moderatorNotes: "Reviewing text comparison against claimant's publication.",
            createdAt: new Date(),
            resolvedAt: null,
          },
          {
            id: "appeal-sample-02",
            claimantName: "Valerius Frost (Creator Appeal)",
            claimantEmail: "creator@ficforge.org",
            copyrightedWorkDescription: "Appeal against automated rating escalation on 'Modi Consectetur Od'",
            allegedInfringingUrls: "https://ficforge.org/story/modi-consectetur-od",
            digitalSignature: "Valerius Frost",
            status: "UNDER_REVIEW" as any,
            moderatorNotes: "Author claims mature themes do not violate Explicit TOS standards.",
            createdAt: new Date(Date.now() - 86400000),
            resolvedAt: null,
          },
        ];
      }

      return NextResponse.json({ success: true, tickets });
    }

    // 3.5 IMMUTABLE STAFF AUDIT LOGS
    if (tab === "audit_logs") {
      const logs = await prisma.moderationAuditLog.findMany({
        orderBy: { timestamp: "desc" },
        take: 200,
      });

      return NextResponse.json({
        success: true,
        auditLogs: logs,
        totalLogs: logs.length,
      });
    }

    // 3.6 PHASE 5 FINANCIAL AUDIT DESK & PAYPAL LEDGER
    if (tab === "finance") {
      const [walletAgg, vaultAgg, ledgerEntries, payoutRequests, totalGrossAgg, , recentUnlocks, recentTips] = await Promise.all([
        prisma.sparksWallet.aggregate({
          _sum: {
            balanceSparks: true,
            purchasedSparks: true,
            bonusSparks: true,
            earnedSparks: true,
          },
        }),
        prisma.creatorVault.aggregate({
          _sum: {
            clearedBalanceUsd: true,
            pendingHoldingUsd: true,
          },
        }),
        prisma.financialLedger.findMany({
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
        prisma.payoutRequest.findMany({
          include: {
            creatorVault: {
              include: {
                user: { select: { id: true, username: true, email: true } },
              },
            },
          },
          orderBy: { requestedAt: "desc" },
          take: 30,
        }),
        prisma.financialLedger.aggregate({
          _sum: {
            subtotalUsd: true,
            taxAmountUsd: true,
            grossAmountUsd: true,
            netPlatformRevenueUsd: true,
            gatewayFeeUsd: true,
            entitlementReserveUsd: true,
            reversalAmountUsd: true,
          },
        }),
        prisma.chapterPassGrant.aggregate({
          where: { expiresAt: { gt: new Date() }, unitsRemaining: { gt: 0 } },
          _sum: { unitsRemaining: true },
        }),
        prisma.fastPassUnlock.findMany({
          include: {
            user: { select: { username: true } },
            chapter: {
              select: {
                chapterNumber: true,
                title: true,
                fastPassPriceSparks: true,
                story: {
                  select: {
                    title: true,
                    slug: true,
                    author: { select: { username: true } },
                  },
                },
              },
            },
          },
          orderBy: { unlockedAt: "desc" },
          take: 25,
        }),
        prisma.sparksTransaction.findMany({
          where: { type: "TIP_AUTHOR", amount: { gt: 0 } },
          include: {
            wallet: {
              include: {
                user: { select: { username: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
      ]);

      const unredeemedSparks =
        (walletAgg._sum.purchasedSparks || 0) + (walletAgg._sum.bonusSparks || 0);
      const activeHalfPassUnits = Number(
        (await prisma.chapterPassGrant.aggregate({
          where: { expiresAt: { gt: new Date() }, unitsRemaining: { gt: 0 } },
          _sum: { unitsRemaining: true },
        }))._sum.unitsRemaining || 0
      );

      const creatorVaults = await prisma.creatorVault.findMany({
        where: {
          OR: [{ pendingHoldingUsd: { gt: 0 } }, { clearedBalanceUsd: { gt: 0 } }],
        },
        include: {
          user: { select: { id: true, username: true, email: true } },
        },
        orderBy: [{ pendingHoldingUsd: "desc" }, { clearedBalanceUsd: "desc" }],
        take: 50,
      });

      return NextResponse.json({
        success: true,
        finance: {
          paypalConfigured: isPayPalConfigured(),
          paypalMode: getPayPalMode(),
          circulatingSparks:
            unredeemedSparks + (walletAgg._sum.earnedSparks || 0),
          spendableSparksPool: unredeemedSparks,
          earnedSparksPool: walletAgg._sum.earnedSparks || 0,
          totalGrossUsd: Number(totalGrossAgg._sum.grossAmountUsd || 0),
          totalSubtotalUsd: Number(totalGrossAgg._sum.subtotalUsd || 0),
          totalTaxCollectedUsd: Number(totalGrossAgg._sum.taxAmountUsd || 0),
          totalGatewayFeesUsd: Number(totalGrossAgg._sum.gatewayFeeUsd || 0),
          totalEntitlementReserveUsd: Number(totalGrossAgg._sum.entitlementReserveUsd || 0),
          totalReversalsUsd: Number(totalGrossAgg._sum.reversalAmountUsd || 0),
          totalNetPlatformUsd: Number(totalGrossAgg._sum.netPlatformRevenueUsd || 0),
          totalClearedVaultUsd: Number(vaultAgg._sum.clearedBalanceUsd || 0),
          totalPendingHoldingUsd: Number(vaultAgg._sum.pendingHoldingUsd || 0),
          outstandingSparksReserveUsd: Number((unredeemedSparks * 0.0082).toFixed(2)),
          outstandingPassesReserveUsd: Number((activeHalfPassUnits * 0.205).toFixed(2)),
          activeHalfPassUnits,
          ledgerEntries: ledgerEntries.map((l) => ({
            id: l.id,
            transactionType: l.transactionType,
            subtotalUsd: Number(l.subtotalUsd),
            taxAmountUsd: Number(l.taxAmountUsd),
            taxJurisdiction: l.taxJurisdiction,
            grossAmountUsd: Number(l.grossAmountUsd),
            gatewayFeeUsd: Number(l.gatewayFeeUsd),
            entitlementReserveUsd: Number(l.entitlementReserveUsd),
            netPlatformRevenueUsd: Number(l.netPlatformRevenueUsd),
            paypalTransactionId: l.paypalTransactionId,
            createdAt: l.createdAt.toISOString(),
          })),
          payoutRequests: payoutRequests.map((p) => ({
            id: p.id,
            username: p.creatorVault?.user?.username || "creator",
            paypalEmail: p.creatorVault?.paypalEmail || p.creatorVault?.user?.email || "",
            amountUsd: Number(p.amountUsd),
            sparksDeducted: p.sparksDeducted,
            status: p.status,
            paypalPayoutBatchId: p.paypalPayoutBatchId,
            requestedAt: p.requestedAt.toISOString(),
            processedAt: p.processedAt?.toISOString() || null,
          })),
          creatorVaults: creatorVaults.map((v) => ({
            vaultId: v.id,
            userId: v.userId,
            username: v.user?.username || "creator",
            email: v.paypalEmail || v.user?.email || "",
            pendingHoldingUsd: Number(v.pendingHoldingUsd),
            clearedBalanceUsd: Number(v.clearedBalanceUsd),
            isEligibleForPayout: Number(v.clearedBalanceUsd) >= MIN_PAYOUT_THRESHOLD_USD,
          })),
          unlockLedger: [
            ...recentUnlocks.map((u) => {
              const sparksSpent = u.sparksSpent || 0;
              const effectiveSparks =
                sparksSpent > 0 ? sparksSpent : u.chapter?.fastPassPriceSparks || 0;
              const creatorShareUsd =
                u.creatorUsd != null
                  ? Number(u.creatorUsd)
                  : Number(((effectiveSparks * 0.82) / 100).toFixed(3));
              const grossUsd = Number((effectiveSparks / 100).toFixed(3));
              const platformFeeUsd = Number(Math.max(0, grossUsd - creatorShareUsd).toFixed(3));
              return {
                id: u.id,
                entryType: "UNLOCK" as const,
                readerUsername: u.user?.username || "reader",
                authorUsername: u.chapter?.story?.author?.username || "creator",
                storyTitle: u.chapter?.story?.title || "Story",
                chapterNumber: u.chapter?.chapterNumber || 1,
                chapterTitle: u.chapter?.title || "Chapter",
                sparksSpent,
                sparksValue: effectiveSparks,
                halfPassUnitsUsed: u.halfPassUnitsUsed || 0,
                creatorShareUsd,
                platformFeeUsd,
                unlockedAt: u.unlockedAt.toISOString(),
              };
            }),
            ...recentTips.map((t) => {
              const sparks = Math.abs(t.amount || 0);
              const creatorShareUsd = Number(((sparks * 0.82) / 100).toFixed(3));
              const platformFeeUsd = Number(((sparks * 0.18) / 100).toFixed(3));
              const senderMatch = t.note?.match(/from @([a-zA-Z0-9_-]+)/i);
              return {
                id: `tip-${t.id}`,
                entryType: "TIP" as const,
                readerUsername: senderMatch ? senderMatch[1] : "reader",
                authorUsername: t.wallet?.user?.username || "creator",
                storyTitle: "Creator Tip",
                chapterNumber: 0,
                chapterTitle: t.note || `${sparks} Sparks Tip`,
                sparksSpent: sparks,
                sparksValue: sparks,
                halfPassUnitsUsed: 0,
                creatorShareUsd,
                platformFeeUsd,
                unlockedAt: t.createdAt.toISOString(),
              };
            }),
          ].sort((a, b) => new Date(b.unlockedAt).getTime() - new Date(a.unlockedAt).getTime()),
        },
      });
    }

    // 4. OVERVIEW TELEMETRY & DB HEALTH
    const startPing = Date.now();
    const [totalStories, totalChapters, totalUsers, activeSpotlights, totalAuditLogs] = await Promise.all([
      prisma.story.count(),
      prisma.chapter.count(),
      prisma.user.count(),
      prisma.spotlightPromotion.count({
        where: {
          status: "ACTIVE",
          endDate: { gt: new Date() },
        },
      }),
      prisma.moderationAuditLog.count(),
    ]);
    const pingMs = Date.now() - startPing;

    return NextResponse.json({
      success: true,
      telemetry: {
        database: "Neon PostgreSQL",
        status: "HEALTHY_ONLINE",
        latencyMs: pingMs,
        totalStories,
        totalChapters,
        totalUsers,
        activeSpotlights,
        totalAuditLogs,
      },
    });
  } catch (error: any) {
    console.error("Admin API GET error:", error);
    return NextResponse.json({ success: false, message: error?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeStaffRequest();
    if (auth.errorResponse) return auth.errorResponse;
    const session = auth.session;
    const body = await request.json().catch(() => ({}));
    const {
      action,
      storySlug,
      rating,
      status,
      userId,
      role,
      isVerified,
      ticketId,
      ticketStatus,
      notes,
      pinDays,
      tags,
      reason,
      policyViolated,
      notifyAuthor = true,
      isAppealable = true,
      title,
      message,
      actionTaken,
    } = body;

    // 1. UPDATE STORY RATING (Escalation with Official Author Notification)
    if (action === "UPDATE_STORY_RATING" && storySlug) {
      await ensureStoryPaidColumns();
      const normalizedRating = rating || "GENERAL";
      const isExplicit = normalizedRating === "EXPLICIT";
      const story = await prisma.story.findUnique({
        where: { slug: storySlug },
        include: { author: true },
      });

      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      const remainsPaidEligible = isStoryPaidEligible(story.classification, normalizedRating);

      const updated = await prisma.story.update({
        where: { slug: storySlug },
        data: {
          rating: normalizedRating,
          isExplicit18Plus: isExplicit,
          ...(!remainsPaidEligible ? { monetizationMode: "FREE" } : {}),
        },
      });

      if (!remainsPaidEligible) {
        await prisma.chapter.updateMany({
          where: { storyId: story.id, isFastPass: true },
          data: {
            isFastPass: false,
            fastPassPriceSparks: 0,
            fastPassUnlockAt: null,
            isPublished: true,
            scheduledPublishAt: null,
          },
        });
      }

      // Dispatch official notification to author
      if (notifyAuthor && story.authorId) {
        const policyTitle = policyViolated || "FicForge TOS §3.1 — Accurate Age Rating Classification";
        const baseExplanation =
          reason ||
          `Following safety inspection or reader reports, the content rating for your story "${story.title}" has been updated to ${normalizedRating} to reflect mature or explicit themes. Chapter prose remains untouched.`;
        const explanation = !remainsPaidEligible
          ? `${baseExplanation} Because this story is no longer Original + Explicit (18+), Paid / Fast Pass chapter locks have been released to Free.`
          : baseExplanation;

        await prisma.notification.create({
          data: {
            userId: story.authorId,
            type: "RATING_ESCALATION",
            title: `Content Rating Notice: "${story.title}"`,
            message: explanation,
            storyId: story.id,
            storyTitle: story.title,
            storySlug: story.slug,
            policyViolated: policyTitle,
            actionTaken: `Content Rating Changed to ${rating}`,
            reason: explanation,
            moderatorNotes: notes || `Moderated by ${session?.username || "Staff Moderator"}`,
            isAppealable: Boolean(isAppealable),
          },
        }).catch((e) => console.error("Failed to create rating notification:", e));
      }

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "RATING_ESCALATION",
        targetType: "STORY",
        targetId: story.id,
        targetTitle: story.title,
        details: `Content rating escalated from ${story.rating} to ${rating}.`,
        reason: policyViolated ? `${policyViolated}: ${reason || ""}` : (reason || "Rating escalation"),
      });

      return NextResponse.json({
        success: true,
        message: `Content rating for "${updated.title}" updated to ${rating}. Official notification dispatched to author.`,
        story: updated,
      });
    }

    // 2. FORCE UNPUBLISH / PUBLISH STORY (With Official Author Notification)
    if (action === "UPDATE_STORY_STATUS" && storySlug) {
      const story = await prisma.story.findUnique({
        where: { slug: storySlug },
        include: { author: true },
      });

      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      const updated = await prisma.story.update({
        where: { slug: storySlug },
        data: {
          status: status || "ONGOING",
        },
      });

      // Dispatch official notification to author upon unpublishing / status change
      const isUnpublishing = status === "DRAFT";
      if (notifyAuthor && story.authorId) {
        const policyTitle =
          policyViolated ||
          (isUnpublishing
            ? "FicForge Community Guidelines §2.4 — Temporary Content Suspension"
            : "FicForge Publishing Guidelines §1.0 — Content Restoration");
        const actionText = isUnpublishing
          ? "Story Temporarily Unpublished / Hidden"
          : "Story Publication Restored";
        const explanation =
          reason ||
          (isUnpublishing
            ? `Your story "${story.title}" has been temporarily unpublished and hidden from public reader feeds pending safety review. Your original written manuscript and chapter prose remain 100% intact and preserved in your account.`
            : `Your story "${story.title}" has been successfully restored to public visibility. Readers can now access all published chapters.`);

        await prisma.notification.create({
          data: {
            userId: story.authorId,
            type: isUnpublishing ? "STORY_UNPUBLISHED" : "POLICY_VIOLATION",
            title: isUnpublishing
              ? `Enforcement Notice: "${story.title}" Temporarily Unpublished`
              : `Restoration Notice: "${story.title}" Restored to Public Discovery`,
            message: explanation,
            storyId: story.id,
            storyTitle: story.title,
            storySlug: story.slug,
            policyViolated: policyTitle,
            actionTaken: actionText,
            reason: explanation,
            moderatorNotes: notes || `Logged by ${session?.username || "Staff Moderator"}`,
            isAppealable: Boolean(isAppealable),
          },
        }).catch((e) => console.error("Failed to create unpublish notification:", e));
      }

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: isUnpublishing ? "STORY_UNPUBLISH" : "STORY_PUBLISH",
        targetType: "STORY",
        targetId: story.id,
        targetTitle: story.title,
        details: `Story publication status changed from ${story.status} to ${status}. (${isUnpublishing ? "Hidden / Unpublished from public discovery" : "Restored to public reader feeds"})`,
        reason: policyViolated ? `${policyViolated}: ${reason || ""}` : (reason || "Publication status toggle"),
      });

      return NextResponse.json({
        success: true,
        message: `Publication status for "${updated.title}" changed to ${status}. ${notifyAuthor ? "Official notice dispatched to author." : ""}`,
        story: updated,
      });
    }

    // 3. USER ROLE ELEVATION / DEMOTION (RBAC: SUPER_ADMIN ONLY)
    if (action === "UPDATE_USER_ROLE" && userId && role) {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Unauthorized: Only Super Administrators have authority to modify user roles or appoint staff." },
          { status: 403 }
        );
      }
      const targetRole = (role === "USER" || role === "READER") ? "CREATOR" : role;
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: { role: targetRole as any },
      });

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Super Admin",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_ROLE_CHANGE",
        targetType: "USER",
        targetId: updatedUser.id,
        targetTitle: `@${updatedUser.username}`,
        details: `Account role modified to ${role}.`,
        reason: "Super Admin Role Modification",
      });

      // Staff Security & RBAC Alert on staff role changes
      if (targetRole === "MODERATOR" || targetRole === "SUPER_ADMIN" || role === "USER") {
        const superAdmins = await prisma.user.findMany({
          where: { role: "SUPER_ADMIN" },
          select: { id: true },
        });
        await Promise.all(
          superAdmins.map((sa) =>
            prisma.notification
              .create({
                data: {
                  userId: sa.id,
                  type: "SYSTEM",
                  title: `🛡️ RBAC Security Alert: @${updatedUser.username} → ${role}`,
                  message: `Staff role change executed by @${session?.username || "admin"}: @${updatedUser.username} set to ${role}.`,
                  actionTaken: `RBAC Alert: ${role}`,
                  isAppealable: false,
                },
              })
              .catch(() => {})
          )
        );
      }

      return NextResponse.json({
        success: true,
        message: `User ${updatedUser.username} role updated to ${role}.`,
        user: updatedUser,
      });
    }

    // 4. USER VERIFICATION TOGGLE
    if (action === "TOGGLE_USER_VERIFIED" && userId) {
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: { isVerified: Boolean(isVerified) },
      });

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_VERIFIED_TOGGLE",
        targetType: "USER",
        targetId: updatedUser.id,
        targetTitle: `@${updatedUser.username}`,
        details: `User verification toggled to ${Boolean(isVerified)}.`,
      });

      return NextResponse.json({
        success: true,
        message: `User ${updatedUser.username} verification status updated.`,
        user: updatedUser,
      });
    }

    // 5. STAFF MANUAL SPOTLIGHT PIN
    if (action === "PIN_SPOTLIGHT" && storySlug) {
      const story = await prisma.story.findUnique({
        where: { slug: storySlug },
        include: { author: true },
      });

      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      const days = Number(pinDays) || 3;
      const now = new Date();
      const end = new Date(now.getTime() + days * 86400000);

      const promotion = await prisma.spotlightPromotion.create({
        data: {
          storyId: story.id,
          userId: story.authorId,
          creditsSpent: 0, // Staff complimentary pin
          startDate: now,
          endDate: end,
          status: "ACTIVE",
        },
      });

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "SPOTLIGHT_PIN",
        targetType: "STORY",
        targetId: story.id,
        targetTitle: story.title,
        details: `Complimentary staff pin to homepage spotlight for ${days} days.`,
        reason: "Staff Manual Spotlight Pin",
      });

      return NextResponse.json({
        success: true,
        message: `Story "${story.title}" pinned to Creator Spotlight for ${days} days by Staff.`,
        promotion,
      });
    }

    // 6. UPDATE DMCA / COMPLIANCE TICKET
    if (action === "UPDATE_TICKET" && ticketId) {
      try {
        const updatedTicket = await prisma.takedownTicket.update({
          where: { id: ticketId },
          data: {
            status: ticketStatus || "UNDER_REVIEW",
            moderatorNotes: notes || undefined,
            resolvedAt: ticketStatus === "ACCEPTED_REMOVED" || ticketStatus === "REJECTED" ? new Date() : undefined,
          },
        });

        // Record immutable audit log
        const auditAction =
          ticketStatus === "ACCEPTED_REMOVED"
            ? "TAKEDOWN_ISSUED"
            : ticketStatus === "REJECTED"
            ? "TICKET_REJECTED"
            : "TICKET_RESOLVED";

        await recordAuditLog({
          moderatorId: session?.id || "admin_master",
          moderatorName: session?.username || session?.name || "Staff Moderator",
          moderatorEmail: session?.email || "admin@ficforge.org",
          actionType: auditAction,
          targetType: "COMPLIANCE_TICKET",
          targetId: ticketId,
          targetTitle: updatedTicket?.claimantName || `Ticket ${ticketId}`,
          details: `Compliance ticket transitioned to ${ticketStatus}.`,
          reason: notes || undefined,
        });

        return NextResponse.json({
          success: true,
          message: `Ticket ${ticketId} updated to ${ticketStatus}.`,
          ticket: updatedTicket,
        });
      } catch {
        // If ticket was sample mock, return success
        return NextResponse.json({
          success: true,
          message: `Ticket status updated to ${ticketStatus}.`,
        });
      }
    }

    // 7. MODERATE STORY TAGS (STAFF / MODERATOR ACTION)
    if (action === "UPDATE_STORY_TAGS" && storySlug && tags) {
      const story = await prisma.story.findUnique({
        where: { slug: storySlug },
      });

      if (!story) {
        return NextResponse.json({ success: false, message: "Story not found." }, { status: 404 });
      }

      // Remove existing StoryTag relations for this story
      await prisma.storyTag.deleteMany({
        where: { storyId: story.id },
      });

      // Helper function to link or create tags
      const linkTags = async (tagNames: string[], type: "WARNING" | "RELATIONSHIP" | "CHARACTER" | "GENERAL") => {
        if (!Array.isArray(tagNames)) return;
        for (const rawName of tagNames) {
          const name = rawName.trim();
          if (!name) continue;
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || `tag-${Date.now()}`;

          let tag = await prisma.tag.findUnique({ where: { name } });
          if (!tag) {
            tag = await prisma.tag.create({
              data: {
                name,
                slug: `${slug}-${Math.floor(Math.random() * 10000)}`,
                type,
              },
            });
          }

          await prisma.storyTag.create({
            data: {
              storyId: story.id,
              tagId: tag.id,
            },
          }).catch(() => {});
        }
      };

      await linkTags(tags.warnings || [], "WARNING");
      await linkTags(tags.pairings || [], "RELATIONSHIP");
      await linkTags(tags.characters || [], "CHARACTER");
      await linkTags(tags.general || [], "GENERAL");

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "TAG_MODERATION",
        targetType: "STORY_TAGS",
        targetId: story.id,
        targetTitle: story.title,
        details: `Story tags moderated across categories without modifying chapter prose. Warnings: ${(tags.warnings || []).join(", ") || "None"}`,
        reason: "Misleading / Prohibited Story Tag Correction",
      });

      return NextResponse.json({
        success: true,
        message: `Tags for "${story.title}" successfully moderated without modifying chapter prose.`,
        tags,
      });
    }

    // 8. DISPATCH OFFICIAL MODERATION NOTICE TO AUTHOR
    if (action === "DISPATCH_OFFICIAL_NOTICE" && (storySlug || userId)) {
      let targetUserId = userId;
      let story = null;
      if (storySlug) {
        story = await prisma.story.findUnique({
          where: { slug: storySlug },
          include: { author: true },
        });
        if (story) targetUserId = story.authorId;
      }

      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target author not found." }, { status: 404 });
      }

      const notification = await prisma.notification.create({
        data: {
          userId: targetUserId,
          type: "POLICY_VIOLATION",
          title: title || `Official Trust & Safety Notice${story ? `: "${story.title}"` : ""}`,
          message: message || reason || "An official policy determination has been issued regarding your FicForge content.",
          storyId: story?.id,
          storyTitle: story?.title,
          storySlug: story?.slug,
          policyViolated: policyViolated || "FicForge Community Guidelines §2.0 — Content Compliance",
          actionTaken: actionTaken || "Official Policy Warning & Remediation Notice",
          reason: reason || message || "Safety inspection completed by moderation staff.",
          moderatorNotes: notes || `Dispatched by ${session?.username || "Staff Moderator"}`,
          isAppealable: Boolean(isAppealable),
        },
      });

      // Record immutable audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "OFFICIAL_NOTICE_DISPATCHED",
        targetType: story ? "STORY" : "USER",
        targetId: story?.id || targetUserId,
        targetTitle: story?.title || `@User`,
        details: `Official policy notice dispatched to author: "${notification.title}". Action: ${notification.actionTaken}`,
        reason: notification.reason || notification.policyViolated || undefined,
      });

      return NextResponse.json({
        success: true,
        message: `Official policy violation notice dispatched to author successfully.`,
        notification,
      });
    }

    // ==========================================
    // ACTION: MUTE_USER_COMMENTS (Tiered & Indefinite Workflow)
    // ==========================================
    if (action === "MUTE_USER_COMMENTS") {
      const targetUserId = body.userId || body.targetUserId;
      const durationHours = Number(body.durationHours);
      const muteReason = body.reason || "Violating Community Conduct: Harassment in Chapter Discussions";
      const modNotes = body.notes || "";
      const evidence = body.evidence || "";

      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target user ID is required." }, { status: 400 });
      }

      const user = await prisma.user.findFirst({
        where: {
          OR: [{ id: targetUserId }, { username: targetUserId }, { email: targetUserId }],
        },
        include: { profile: true },
      });

      if (!user) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const staffName = session?.username || session?.name || "Staff Moderator";
      const staffRole = session?.role || "MODERATOR";

      // Case A: INDEFINITE MUTE (-1)
      if (durationHours === -1) {
        // If not Super Admin: Must enter escalation workflow requiring Super Admin sign-off!
        if (staffRole !== "SUPER_ADMIN") {
          const newRequest = await prisma.indefiniteMuteRequest.create({
            data: {
              targetUserId: user.id,
              requestedById: session?.id || "moderator_staff",
              requestedByName: staffName,
              requestedByEmail: session?.email || "moderator@ficforge.org",
              reason: muteReason,
              evidence: evidence || modNotes || "Chapter comment harassment & community conduct violations",
              status: "PENDING",
            },
          });

          await recordAuditLog({
            moderatorId: session?.id || "moderator_staff",
            moderatorName: staffName,
            moderatorEmail: session?.email || "moderator@ficforge.org",
            actionType: "INDEFINITE_MUTE_REQUESTED",
            targetType: "USER",
            targetId: user.id,
            targetTitle: `@${user.username}`,
            details: `Moderator ${staffName} escalated an Indefinite Comment Mute request for @${user.username} to the Super Admin Sign-off queue. Request ID: #${newRequest.id.slice(0, 10)}`,
            reason: muteReason,
          });

          return NextResponse.json({
            success: true,
            isPendingSuperAdmin: true,
            message: `Indefinite restriction request for @${user.username} has been submitted to the Super Admin Sign-off queue. Standard moderators cannot apply permanent restrictions unilaterally.`,
            request: newRequest,
          });
        }

        // If user IS Super Admin: Direct sign-off & immediate execution
        const updatedUser = await prisma.user.update({
          where: { id: user.id },
          data: {
            commentMutedIndefinite: true,
            commentMuteReason: muteReason,
            indefiniteMuteApprovedBy: staffName,
            indefiniteMuteApprovedAt: new Date(),
            commentMutedAt: new Date(),
            commentMutedBy: staffName,
          },
        });

        // Record request as automatically approved by Super Admin
        await prisma.indefiniteMuteRequest.create({
          data: {
            targetUserId: user.id,
            requestedById: session?.id || "admin_master",
            requestedByName: staffName,
            requestedByEmail: session?.email || "admin@ficforge.org",
            reason: muteReason,
            evidence: evidence || modNotes || "Direct Super Admin Enforcement",
            status: "APPROVED",
            reviewedById: session?.id || "admin_master",
            reviewedByName: staffName,
            decisionNotes: modNotes || "Direct Super Admin Executive Sign-off",
            resolvedAt: new Date(),
          },
        });

        const notification = await prisma.notification.create({
          data: {
            userId: user.id,
            type: "COMMENT_MUTED_INDEFINITE",
            title: "Account Notice: Comment Privileges Permanently Suspended",
            message: `Following Super Admin review, your commenting privileges on FicForge have been indefinitely suspended due to severe or persistent violations of community conduct guidelines (${muteReason}). Reading and personal library access remain active.`,
            policyViolated: muteReason,
            actionTaken: "Commenting Privileges Indefinitely Suspended (Super Admin Sign-off)",
            reason: muteReason,
            moderatorNotes: modNotes || `Direct Super Admin Sign-off by ${staffName}`,
            isAppealable: false,
          },
        });

        await recordAuditLog({
          moderatorId: session?.id || "admin_master",
          moderatorName: staffName,
          moderatorEmail: session?.email || "admin@ficforge.org",
          actionType: "INDEFINITE_MUTE_APPROVED",
          targetType: "USER",
          targetId: user.id,
          targetTitle: `@${user.username}`,
          details: `Super Admin ${staffName} directly signed off and applied Indefinite Comment Mute on user @${user.username}. Reason: ${muteReason}`,
          reason: muteReason,
        });

        return NextResponse.json({
          success: true,
          message: `Indefinite commenting restriction signed off and applied to @${user.username}.`,
          user: {
            id: updatedUser.id,
            username: updatedUser.username,
            commentMutedIndefinite: true,
            commentMuteReason: updatedUser.commentMuteReason,
          },
          notification,
        });
      }

      // Case B: TEMPORARY TIERS (24 Hours, 3 Days, 7 Days, 30 Days)
      const hours = durationHours > 0 ? durationHours : 24;
      const mutedUntil = new Date(Date.now() + hours * 3600 * 1000);
      let durationLabel = `${hours} Hours`;
      if (hours === 72) durationLabel = "3 Days";
      else if (hours === 168) durationLabel = "7 Days";
      else if (hours === 720) durationLabel = "30 Days";

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          commentMutedUntil: mutedUntil,
          commentMuteReason: muteReason,
          commentMutedAt: new Date(),
          commentMutedBy: staffName,
        },
      });

      // Dispatch Official User Notification
      const notification = await prisma.notification.create({
        data: {
          userId: user.id,
          type: "COMMENT_MUTED",
          title: `Account Notice: Comment Privileges Suspended (${durationLabel})`,
          message: `Your commenting privileges on FicForge have been temporarily suspended for ${durationLabel} (until ${mutedUntil.toLocaleString()}) by platform moderation staff. Reason: ${muteReason}. You can still browse and read stories without interruption.`,
          policyViolated: muteReason,
          actionTaken: `Commenting Privileges Muted (${durationLabel})`,
          reason: muteReason,
          moderatorNotes: modNotes || `Muted for ${durationLabel} by ${staffName}`,
          isAppealable: false,
        },
      });

      // Immutable Audit Log Entry
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: staffName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_COMMENT_MUTED",
        targetType: "USER",
        targetId: user.id,
        targetTitle: `@${user.username}`,
        details: `User @${user.username} commenting privileges muted for ${durationLabel} (until ${mutedUntil.toISOString()}). Reason: ${muteReason}`,
        reason: muteReason,
      });

      return NextResponse.json({
        success: true,
        message: `Commenting privileges for @${user.username} suspended for ${durationLabel} (until ${mutedUntil.toLocaleString()}).`,
        user: {
          id: updatedUser.id,
          username: updatedUser.username,
          commentMutedUntil: updatedUser.commentMutedUntil,
          commentMuteReason: updatedUser.commentMuteReason,
        },
        notification,
      });
    }

    // ==========================================
    // ACTION: APPROVE_INDEFINITE_MUTE (Super Admin Sign-off)
    // ==========================================
    if (action === "APPROVE_INDEFINITE_MUTE") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Super Admin privileges required to sign off on indefinite comment restrictions." },
          { status: 403 }
        );
      }

      const { requestId, decisionNotes } = body;
      if (!requestId) {
        return NextResponse.json({ success: false, message: "Missing required requestId." }, { status: 400 });
      }

      const request = await prisma.indefiniteMuteRequest.findUnique({
        where: { id: requestId },
        include: { targetUser: true },
      });

      if (!request || !request.targetUser) {
        return NextResponse.json({ success: false, message: "Mute request not found." }, { status: 404 });
      }

      const superAdminName = session?.username || session?.name || "Super Admin";

      // 1. Update Request to APPROVED
      const updatedRequest = await prisma.indefiniteMuteRequest.update({
        where: { id: requestId },
        data: {
          status: "APPROVED",
          reviewedById: session?.id || "super_admin",
          reviewedByName: superAdminName,
          decisionNotes: decisionNotes || "Approved after Super Admin compliance review.",
          resolvedAt: new Date(),
        },
      });

      // 2. Lock User Indefinitely
      const updatedUser = await prisma.user.update({
        where: { id: request.targetUserId },
        data: {
          commentMutedIndefinite: true,
          commentMuteReason: request.reason,
          indefiniteMuteApprovedBy: superAdminName,
          indefiniteMuteApprovedAt: new Date(),
          commentMutedAt: new Date(),
          commentMutedBy: superAdminName,
        },
      });

      // 3. Dispatch Notification
      await prisma.notification.create({
        data: {
          userId: request.targetUserId,
          type: "COMMENT_MUTED_INDEFINITE",
          title: "Account Notice: Comment Privileges Permanently Suspended",
          message: `Following executive review by Super Admin ${superAdminName}, your commenting privileges on FicForge have been indefinitely suspended due to severe or persistent violations of community conduct guidelines (${request.reason}). Reading and personal library access remain unaffected.`,
          policyViolated: request.reason,
          actionTaken: "Commenting Privileges Indefinitely Suspended (Super Admin Sign-off)",
          reason: request.reason,
          moderatorNotes: decisionNotes || `Approved by ${superAdminName}`,
          isAppealable: false,
        },
      });

      // 4. Log Audit
      await recordAuditLog({
        moderatorId: session?.id || "super_admin",
        moderatorName: superAdminName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "INDEFINITE_MUTE_APPROVED",
        targetType: "USER",
        targetId: request.targetUserId,
        targetTitle: `@${request.targetUser.username}`,
        details: `Super Admin ${superAdminName} signed off and APPROVED indefinite comment mute for @${request.targetUser.username}. Request ID: #${requestId}. Reason: ${request.reason}`,
        reason: request.reason,
      });

      return NextResponse.json({
        success: true,
        message: `Indefinite comment restriction approved and signed off for @${request.targetUser.username}.`,
        request: updatedRequest,
        user: updatedUser,
      });
    }

    // ==========================================
    // ACTION: REJECT_INDEFINITE_MUTE (Super Admin Sign-off)
    // ==========================================
    if (action === "REJECT_INDEFINITE_MUTE") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Super Admin privileges required to review indefinite comment restrictions." },
          { status: 403 }
        );
      }

      const { requestId, decisionNotes, downgradeHours } = body;
      if (!requestId) {
        return NextResponse.json({ success: false, message: "Missing required requestId." }, { status: 400 });
      }

      const request = await prisma.indefiniteMuteRequest.findUnique({
        where: { id: requestId },
        include: { targetUser: true },
      });

      if (!request || !request.targetUser) {
        return NextResponse.json({ success: false, message: "Mute request not found." }, { status: 404 });
      }

      const superAdminName = session?.username || session?.name || "Super Admin";

      // 1. Update Request to REJECTED
      const updatedRequest = await prisma.indefiniteMuteRequest.update({
        where: { id: requestId },
        data: {
          status: "REJECTED",
          reviewedById: session?.id || "super_admin",
          reviewedByName: superAdminName,
          decisionNotes: decisionNotes || "Super Admin rejected indefinite restriction; downgraded or dismissed.",
          resolvedAt: new Date(),
        },
      });

      // 2. If Super Admin chose to downgrade to temporary mute instead of outright dismissal
      if (downgradeHours && Number(downgradeHours) > 0) {
        const hours = Number(downgradeHours);
        const mutedUntil = new Date(Date.now() + hours * 3600 * 1000);
        let durationLabel = `${hours} Hours`;
        if (hours === 72) durationLabel = "3 Days";
        else if (hours === 168) durationLabel = "7 Days";
        else if (hours === 720) durationLabel = "30 Days";

        await prisma.user.update({
          where: { id: request.targetUserId },
          data: {
            commentMutedUntil: mutedUntil,
            commentMuteReason: request.reason,
            commentMutedAt: new Date(),
            commentMutedBy: superAdminName,
          },
        });

        await prisma.notification.create({
          data: {
            userId: request.targetUserId,
            type: "COMMENT_MUTED",
            title: `Account Notice: Comment Privileges Suspended (${durationLabel})`,
            message: `Following Super Admin review, your commenting privileges have been temporarily set to ${durationLabel} (until ${mutedUntil.toLocaleString()}). Reason: ${request.reason}.`,
            policyViolated: request.reason,
            actionTaken: `Commenting Privileges Muted (${durationLabel})`,
            reason: request.reason,
            isAppealable: false,
          },
        });
      }

      // 3. Log Audit
      await recordAuditLog({
        moderatorId: session?.id || "super_admin",
        moderatorName: superAdminName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "INDEFINITE_MUTE_REJECTED",
        targetType: "USER",
        targetId: request.targetUserId,
        targetTitle: `@${request.targetUser.username}`,
        details: `Super Admin ${superAdminName} REJECTED indefinite comment mute request #${requestId} for @${request.targetUser.username}.${downgradeHours ? ` Downgraded to ${downgradeHours}h temporary mute.` : " Restriction dismissed."}`,
        reason: decisionNotes || "Super Admin Discretion",
      });

      return NextResponse.json({
        success: true,
        message: `Indefinite restriction request rejected for @${request.targetUser.username}.${downgradeHours ? ` Downgraded to ${downgradeHours}h temporary mute.` : ""}`,
        request: updatedRequest,
      });
    }

    // ==========================================
    // ACTION: REVOKE_INDEFINITE_MUTE (Super Admin Sign-off)
    // ==========================================
    if (action === "REVOKE_INDEFINITE_MUTE") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Only Super Administrators can lift an indefinite comment restriction." },
          { status: 403 }
        );
      }

      const targetUserId = body.userId || body.targetUserId;
      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target user ID is required." }, { status: 400 });
      }

      const user = await prisma.user.findFirst({
        where: {
          OR: [{ id: targetUserId }, { username: targetUserId }, { email: targetUserId }],
        },
      });

      if (!user) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const superAdminName = session?.username || session?.name || "Super Admin";

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          commentMutedIndefinite: false,
          commentMutedUntil: null,
          commentMuteReason: null,
          indefiniteMuteApprovedBy: null,
          indefiniteMuteApprovedAt: null,
        },
      });

      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "COMMENT_UNMUTED",
          title: "Comment Privileges Restored by Super Admin",
          message: "Your permanent commenting suspension on FicForge has been officially revoked by Super Admin review. You are welcome to participate in chapter discussions again in accordance with our community guidelines.",
          actionTaken: "Indefinite Comment Restriction Revoked",
          isAppealable: false,
        },
      });

      await recordAuditLog({
        moderatorId: session?.id || "super_admin",
        moderatorName: superAdminName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "INDEFINITE_MUTE_REVOKED",
        targetType: "USER",
        targetId: user.id,
        targetTitle: `@${user.username}`,
        details: `Super Admin ${superAdminName} revoked indefinite comment restriction for @${user.username}.`,
        reason: "Super Admin Executive Clemency / Good standing",
      });

      return NextResponse.json({
        success: true,
        message: `Indefinite restriction revoked for @${user.username}. Full commenting privileges restored.`,
        user: updatedUser,
      });
    }

    // ==========================================
    // ACTION: UNMUTE_USER_COMMENTS (Lift Restriction)
    // ==========================================
    if (action === "UNMUTE_USER_COMMENTS") {
      const targetUserId = body.userId || body.targetUserId;
      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target user ID is required." }, { status: 400 });
      }

      const user = await prisma.user.findFirst({
        where: {
          OR: [{ id: targetUserId }, { username: targetUserId }, { email: targetUserId }],
        },
      });

      if (!user) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const staffName = session?.username || session?.name || "Staff Moderator";

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          commentMutedUntil: null,
          commentMuteReason: null,
          commentMutedAt: null,
          commentMutedBy: null,
        },
      });

      // Dispatch Restoration Notice
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "COMMENT_UNMUTED",
          title: "Comment Privileges Restored",
          message: "Your commenting privileges on FicForge have been restored by moderation staff. Please continue to engage respectfully and adhere to our community conduct guidelines in chapter discussions.",
          actionTaken: "Comment Restriction Lifted",
          isAppealable: false,
        },
      });

      // Immutable Audit Log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: staffName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_COMMENT_UNMUTED",
        targetType: "USER",
        targetId: user.id,
        targetTitle: `@${user.username}`,
        details: `User @${user.username} comment restriction lifted early by staff.`,
        reason: "Moderator early lift / Good conduct",
      });

      return NextResponse.json({
        success: true,
        message: `Commenting privileges restored for @${user.username}.`,
        user: {
          id: updatedUser.id,
          username: updatedUser.username,
          commentMutedUntil: null,
          commentMuteReason: null,
        },
      });
    }

    // ----------------------------------------------------
    // ACTION: ISSUE_USER_WARNING (Community Guideline Warning)
    // ----------------------------------------------------
    if (action === "ISSUE_USER_WARNING") {
      const targetUserId = body.userId || body.targetUserId;
      const category = body.category || "COMMUNITY_CONDUCT";
      const reason = (body.reason || "").trim();
      const policyRef = (body.policyRef || "").trim() || "FicForge Community Guidelines §3.0";

      if (!targetUserId) {
        return NextResponse.json(
          { success: false, message: "Target user ID is required." },
          { status: 400 }
        );
      }

      if (!reason) {
        return NextResponse.json(
          { success: false, message: "A clear violation reason is required to issue a community warning." },
          { status: 400 }
        );
      }

      const targetUser = await prisma.user.findFirst({
        where: {
          OR: [{ id: targetUserId }, { username: targetUserId }, { email: targetUserId }],
        },
        select: { id: true, username: true, email: true },
      });

      if (!targetUser) {
        return NextResponse.json(
          { success: false, message: "Target user not found in database." },
          { status: 404 }
        );
      }

      const categoryLabels: Record<string, string> = {
        HARASSMENT: "Harassment, Bullying or Abusive Conduct (§3.1)",
        TOXICITY: "Hate Speech, Slurs or Targeted Toxicity (§3.2)",
        UNMARKED_SPOILERS: "Unmarked Major Story Spoilers (§3.3)",
        SPAM_PROMOTION: "Spam, Commercial Promotion, or External Scams (§3.4)",
        INAPPROPRIATE_CONTENT: "Explicit, Inappropriate or Unsafe Content (§3.5)",
        PLAGIARISM_COPYRIGHT: "Suspected Plagiarism or Copyright Violation (§3.6)",
        COMMUNITY_CONDUCT: "Violation of FicForge Community Conduct Standards (§3.7)",
      };

      const categoryTitle = categoryLabels[category] || category;

      // 1. Create UserWarning record
      const warning = await prisma.userWarning.create({
        data: {
          userId: targetUser.id,
          issuedById: session?.id || null,
          category,
          reason,
          policyRef,
        },
        include: {
          issuedBy: {
            select: { username: true, role: true },
          },
        },
      });

      // 2. Dispatch official notification to the user
      await prisma.notification.create({
        data: {
          userId: targetUser.id,
          type: "USER_WARNING",
          title: `⚠️ Official Community Guidelines Warning`,
          message: `FicForge Moderation has placed an official warning on your moderation record regarding: ${categoryTitle}.\n\nReason: "${reason}"\n\nPolicy Reference: ${policyRef}. Please review our Community Standards. Repeated infractions may lead to tiered commenting mutes or temporary account suspensions.`,
          policyViolated: policyRef,
          actionTaken: `Official Warning Logged (${categoryTitle})`,
          reason,
          moderatorNotes: `Issued by ${session?.username || "Staff Moderator"}`,
          isAppealable: true,
        },
      }).catch((notifErr) => console.warn("Warning notification dispatch error:", notifErr));

      // 3. Record immutable staff audit log
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Staff Moderator",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_WARNED",
        targetType: "USER",
        targetId: targetUser.id,
        targetTitle: `@${targetUser.username}`,
        details: `Issued official warning for ${categoryTitle}: "${reason}". Policy: ${policyRef}.`,
        reason,
      });

      // 4. Count total warnings for this user
      const totalWarnings = await prisma.userWarning.count({
        where: { userId: targetUser.id },
      });

      return NextResponse.json({
        success: true,
        message: `Official Community Warning issued to @${targetUser.username}. User has been notified.`,
        warning: {
          id: warning.id,
          category: warning.category,
          reason: warning.reason,
          policyRef: warning.policyRef,
          issuedBy: warning.issuedBy?.username || "Staff Moderator",
          createdAt: warning.createdAt.toISOString(),
        },
        totalWarnings,
      });
    }

    // ==========================================
    // ACTION: SUSPEND_USER_ACCOUNT (Tiered Login Locks: 24h, 3d, 7d, 30d)
    // ==========================================
    if (action === "SUSPEND_USER_ACCOUNT") {
      const targetUserId = body.userId || body.targetUserId;
      const durationHours = Number(body.durationHours) || 24;
      const reason = (body.reason || "Severe or persistent Community Guideline violations").trim();
      const modNotes = (body.notes || "").trim();

      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target user ID is required." }, { status: 400 });
      }

      const user = await prisma.user.findFirst({
        where: {
          OR: [{ id: targetUserId }, { username: targetUserId }, { email: targetUserId }],
        },
      });

      if (!user) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      if (user.role === "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Security Guard: Super Administrator accounts cannot be suspended." },
          { status: 403 }
        );
      }

      const staffName = session?.username || session?.name || "Staff Moderator";
      const suspendedUntil = new Date(Date.now() + durationHours * 3600 * 1000);
      let durationLabel = `${durationHours} Hours`;
      if (durationHours === 72) durationLabel = "3 Days";
      else if (durationHours === 168) durationLabel = "7 Days";
      else if (durationHours === 720) durationLabel = "30 Days";

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          suspendedUntil,
          suspensionReason: reason,
          suspendedAt: new Date(),
          suspendedBy: staffName,
        },
      });

      // Dispatch Official User Notification
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "ACCOUNT_SUSPENDED",
          title: `🔒 Account Suspended (${durationLabel})`,
          message: `Your FicForge account access has been suspended for ${durationLabel} (until ${suspendedUntil.toLocaleString()}) due to: ${reason}. During this lock period, all active sessions are revoked and login is disabled.\n\nNotes: ${modNotes || "Enforced by FicForge Trust & Safety."}`,
          policyViolated: reason,
          actionTaken: `Full Account Login Lock (${durationLabel})`,
          reason,
          moderatorNotes: modNotes || `Suspended for ${durationLabel} by ${staffName}`,
          isAppealable: true,
        },
      }).catch((e) => console.warn("Account suspension notification failed:", e));

      // Immutable Audit Log Entry
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: staffName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_ACCOUNT_SUSPENDED",
        targetType: "USER",
        targetId: user.id,
        targetTitle: `@${user.username}`,
        details: `Account login locked for ${durationLabel} (until ${suspendedUntil.toISOString()}). Reason: ${reason}. Notes: ${modNotes || "N/A"}`,
        reason,
      });

      return NextResponse.json({
        success: true,
        message: `Account for @${user.username} suspended for ${durationLabel} (until ${suspendedUntil.toLocaleString()}).`,
        user: {
          id: updatedUser.id,
          username: updatedUser.username,
          suspendedUntil: updatedUser.suspendedUntil,
          suspensionReason: updatedUser.suspensionReason,
          isSuspended: true,
        },
      });
    }

    // ==========================================
    // ACTION: UNSUSPEND_USER_ACCOUNT (Early Reinstatement)
    // ==========================================
    if (action === "UNSUSPEND_USER_ACCOUNT") {
      const targetUserId = body.userId || body.targetUserId;
      if (!targetUserId) {
        return NextResponse.json({ success: false, message: "Target user ID is required." }, { status: 400 });
      }

      const user = await prisma.user.findFirst({
        where: {
          OR: [{ id: targetUserId }, { username: targetUserId }, { email: targetUserId }],
        },
      });

      if (!user) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const staffName = session?.username || session?.name || "Staff Moderator";

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          suspendedUntil: null,
          suspensionReason: null,
          suspendedAt: null,
          suspendedBy: null,
        },
      });

      // Dispatch Official User Notification
      await prisma.notification.create({
        data: {
          userId: user.id,
          type: "ACCOUNT_UNSUSPENDED",
          title: "🔓 Account Suspension Lifted",
          message: "Your FicForge account suspension has been lifted by moderation staff. Full login and platform access have been restored. Please review our Community Guidelines to maintain good standing.",
          actionTaken: "Account Login Lock Removed",
          reason: "Staff early reinstatement / Appeal granted",
          moderatorNotes: `Reinstated by ${staffName}`,
          isAppealable: false,
        },
      }).catch((e) => console.warn("Account unsuspension notification failed:", e));

      // Immutable Audit Log Entry
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: staffName,
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_ACCOUNT_UNSUSPENDED",
        targetType: "USER",
        targetId: user.id,
        targetTitle: `@${user.username}`,
        details: `Account suspension lifted early for @${user.username}. Full login access restored.`,
        reason: "Early reinstatement / Appeal approved",
      });

      return NextResponse.json({
        success: true,
        message: `Account suspension lifted for @${user.username}. Full login restored.`,
        user: {
          id: updatedUser.id,
          username: updatedUser.username,
          suspendedUntil: null,
          suspensionReason: null,
          isSuspended: false,
        },
      });
    }

    // ==========================================
    // ACTION: RELEASE_HOLDING_BUFFERS (Super Admin Financial Isolation)
    // ==========================================
    if (action === "RELEASE_HOLDING_BUFFERS") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Financial Isolation: Only Super Admins may release creator holding buffers." },
          { status: 403 }
        );
      }

      const vaultsWithPending = await prisma.creatorVault.findMany({
        where: { pendingHoldingUsd: { gt: 0 } },
      });

      let releasedTotalUsd = 0;
      for (const v of vaultsWithPending) {
        const pending = Number(v.pendingHoldingUsd);
        const newCleared = Number((Number(v.clearedBalanceUsd) + pending).toFixed(3));
        releasedTotalUsd += pending;
        await prisma.creatorVault.update({
          where: { id: v.id },
          data: {
            pendingHoldingUsd: 0,
            clearedBalanceUsd: newCleared,
            isEligibleForPayout: newCleared >= MIN_PAYOUT_THRESHOLD_USD,
          },
        });
      }

      return NextResponse.json({
        success: true,
        releasedCount: vaultsWithPending.length,
        releasedTotalUsd: Number(releasedTotalUsd.toFixed(3)),
        message:
          vaultsWithPending.length > 0
            ? `Released $${releasedTotalUsd.toFixed(3)} USD from ${vaultsWithPending.length} creator holding buffer(s) to cleared balance.`
            : "No pending holding balances found to release.",
      });
    }

    // ==========================================
    // ACTION: RELEASE_SINGLE_VAULT (Per-Creator Clearance Approval)
    // ==========================================
    if (action === "RELEASE_SINGLE_VAULT") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Financial Isolation: Only Super Admins may approve creator vault clearance." },
          { status: 403 }
        );
      }

      const vaultId = String(body.vaultId || "").trim();
      const vault = await prisma.creatorVault.findUnique({
        where: { id: vaultId },
        include: { user: { select: { id: true, username: true } } },
      });
      if (!vault) {
        return NextResponse.json({ success: false, message: "Creator Vault not found." }, { status: 404 });
      }

      const pending = Number(vault.pendingHoldingUsd);
      if (pending <= 0) {
        return NextResponse.json({ success: false, message: "No pending holding balance to clear for this creator." }, { status: 400 });
      }

      const newCleared = Number((Number(vault.clearedBalanceUsd) + pending).toFixed(3));
      const now = new Date();

      await prisma.$transaction(async (tx) => {
        await tx.creatorVault.update({
          where: { id: vault.id },
          data: {
            pendingHoldingUsd: 0,
            clearedBalanceUsd: newCleared,
            isEligibleForPayout: newCleared >= MIN_PAYOUT_THRESHOLD_USD,
          },
        });

        const wallet = await tx.sparksWallet.findUnique({ where: { userId: vault.userId } });
        if (wallet) {
          await tx.sparksTransaction.updateMany({
            where: {
              walletId: wallet.id,
              type: { in: ["TIP_AUTHOR", "FAST_PASS_UNLOCK"] },
              amount: { gt: 0 },
              clearedAt: null,
            },
            data: { clearedAt: now },
          });
        }

        await tx.notification
          .create({
            data: {
              userId: vault.userId,
              type: "SYSTEM",
              title: `✅ Creator Earnings Cleared ($${pending.toFixed(3)} USD)`,
              message: `An administrator has approved & cleared $${pending.toFixed(3)} USD from your pending holding buffer into your Cleared Vault ($${newCleared.toFixed(3)} USD).`,
              actionTaken: `Cleared +$${pending.toFixed(3)} USD`,
              isAppealable: false,
            },
          })
          .catch(() => {});
      });

      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Super Admin",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "PAYOUT_DISPATCHED",
        targetType: "CREATOR_VAULT",
        targetId: vault.id,
        targetTitle: `@${vault.user?.username || "creator"}`,
        details: `Approved early clearance of $${pending.toFixed(3)} USD pending holding into cleared balance ($${newCleared.toFixed(3)} USD).`,
        reason: "Super Admin per-creator clearance approval",
      });

      return NextResponse.json({
        success: true,
        message: `Cleared $${pending.toFixed(3)} USD for @${vault.user?.username || "creator"}!`,
      });
    }

    // ==========================================
    // ACTION: DISPATCH_PAYPAL_PAYOUTS (Super Admin Batched PayPal Payouts)
    // ==========================================
    if (action === "DISPATCH_PAYPAL_PAYOUTS") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Financial Isolation: Only Super Admins can authorize PayPal batch payouts." },
          { status: 403 }
        );
      }

      if (!isPayPalConfigured()) {
        return NextResponse.json(
          { success: false, message: "PayPal API credentials are not configured." },
          { status: 503 }
        );
      }

      const pendingRequests = await prisma.payoutRequest.findMany({
        where: { status: "PENDING" },
        include: {
          creatorVault: {
            include: { user: true },
          },
        },
        take: 50,
      });

      if (pendingRequests.length === 0) {
        return NextResponse.json(
          { success: false, message: "No pending creator withdrawal requests in queue." },
          { status: 400 }
        );
      }

      const validItems = pendingRequests
        .map((r) => ({
          requestId: r.id,
          recipientEmail: r.creatorVault?.paypalEmail || r.creatorVault?.user?.email || "",
          amountUsd: Number(r.amountUsd),
          username: r.creatorVault?.user?.username || "creator",
        }))
        .filter((i) => i.recipientEmail && i.amountUsd > 0);

      if (validItems.length === 0) {
        return NextResponse.json(
          { success: false, message: "Pending requests are missing valid PayPal recipient emails." },
          { status: 400 }
        );
      }

      const senderBatchId = `ficforge_batch_${Date.now()}`;
      const batchRes = await createPayPalPayoutBatch({
        senderBatchId,
        items: validItems.map((i) => ({
          recipientEmail: i.recipientEmail,
          amountUsd: i.amountUsd,
          senderItemId: i.requestId,
          note: `FicForge Creator Vault Payout for @${i.username}`,
        })),
      });

      const paypalBatchId = batchRes?.batch_header?.payout_batch_id || senderBatchId;

      await prisma.payoutRequest.updateMany({
        where: { id: { in: validItems.map((i) => i.requestId) } },
        data: {
          status: "COMPLETED",
          paypalPayoutBatchId: paypalBatchId,
          processedAt: new Date(),
        },
      });

      const totalBatchUsd = validItems.reduce((acc, i) => acc + i.amountUsd, 0);
      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Super Admin",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "PAYOUT_DISPATCHED",
        targetType: "PAYOUT_BATCH",
        targetId: paypalBatchId,
        targetTitle: `PayPal Batch (${validItems.length} Creators)`,
        details: `Dispatched PayPal Payout batch #${paypalBatchId} totaling $${totalBatchUsd.toFixed(2)} USD across ${validItems.length} creator(s).`,
        reason: "Semi-monthly Creator Vault batch payout",
      });

      return NextResponse.json({
        success: true,
        paypalBatchId,
        processedCount: validItems.length,
        totalUsd: Number(totalBatchUsd.toFixed(2)),
        message: `PayPal Batch #${paypalBatchId} dispatched ($${totalBatchUsd.toFixed(2)} USD to ${validItems.length} creator(s))!`,
      });
    }

    // ==========================================
    // ACTION: DISPATCH_SINGLE_PAYOUT (Per-Request Dispatch)
    // ==========================================
    if (action === "DISPATCH_SINGLE_PAYOUT") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Financial Isolation: Only Super Admins can dispatch payouts." },
          { status: 403 }
        );
      }
      if (!isPayPalConfigured()) {
        return NextResponse.json(
          { success: false, message: "PayPal API credentials are not configured." },
          { status: 503 }
        );
      }

      const requestId = String(body.requestId || "").trim();
      const reqRow = await prisma.payoutRequest.findUnique({
        where: { id: requestId },
        include: { creatorVault: { include: { user: true } } },
      });
      if (!reqRow || reqRow.status !== "PENDING") {
        return NextResponse.json(
          { success: false, message: "Pending payout request not found." },
          { status: 404 }
        );
      }

      const recipientEmail =
        reqRow.creatorVault?.paypalEmail || reqRow.creatorVault?.user?.email || "";
      const amountUsd = Number(reqRow.amountUsd);
      const username = reqRow.creatorVault?.user?.username || "creator";
      if (!recipientEmail || amountUsd <= 0) {
        return NextResponse.json(
          { success: false, message: "Invalid recipient email or payout amount." },
          { status: 400 }
        );
      }

      const senderBatchId = `ficforge_single_${Date.now()}`;
      const batchRes = await createPayPalPayoutBatch({
        senderBatchId,
        items: [
          {
            recipientEmail,
            amountUsd,
            senderItemId: reqRow.id,
            note: `FicForge Creator Vault Payout for @${username}`,
          },
        ],
      });
      const paypalBatchId = batchRes?.batch_header?.payout_batch_id || senderBatchId;

      await prisma.payoutRequest.update({
        where: { id: reqRow.id },
        data: {
          status: "COMPLETED",
          paypalPayoutBatchId: paypalBatchId,
          processedAt: new Date(),
        },
      });

      if (reqRow.creatorVault?.userId) {
        await prisma.notification
          .create({
            data: {
              userId: reqRow.creatorVault.userId,
              type: "SYSTEM",
              title: `💸 PayPal Payout Sent ($${amountUsd.toFixed(2)} USD)`,
              message: `Your withdrawal of $${amountUsd.toFixed(2)} USD has been dispatched to ${recipientEmail} (Batch #${paypalBatchId}).`,
              actionTaken: `Batch #${paypalBatchId}`,
              isAppealable: false,
            },
          })
          .catch(() => {});
      }

      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Super Admin",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "PAYOUT_DISPATCHED",
        targetType: "PAYOUT_REQUEST",
        targetId: reqRow.id,
        targetTitle: `@${username}`,
        details: `Dispatched single PayPal payout #${paypalBatchId} ($${amountUsd.toFixed(2)} USD) to ${recipientEmail}.`,
        reason: "Super Admin single payout dispatch",
      });

      return NextResponse.json({
        success: true,
        message: `Dispatched $${amountUsd.toFixed(2)} USD to @${username} (Batch #${paypalBatchId})!`,
      });
    }

    // ==========================================
    // ACTION: REJECT_PAYOUT_REQUEST (Refund back to Cleared Vault)
    // ==========================================
    if (action === "REJECT_PAYOUT_REQUEST") {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Financial Isolation: Only Super Admins can reject payout requests." },
          { status: 403 }
        );
      }

      const requestId = String(body.requestId || "").trim();
      const rejectReason = String(body.reason || "Returned to Cleared Vault by Administrator.").trim();
      const reqRow = await prisma.payoutRequest.findUnique({
        where: { id: requestId },
        include: { creatorVault: { include: { user: true } } },
      });
      if (!reqRow || reqRow.status !== "PENDING") {
        return NextResponse.json(
          { success: false, message: "Pending payout request not found." },
          { status: 404 }
        );
      }

      const refundUsd = Number(reqRow.amountUsd);
      const username = reqRow.creatorVault?.user?.username || "creator";

      await prisma.$transaction(async (tx) => {
        await tx.payoutRequest.update({
          where: { id: reqRow.id },
          data: { status: "FAILED", processedAt: new Date() },
        });

        const freshVault = await tx.creatorVault.findUnique({
          where: { id: reqRow.creatorVaultId },
        });
        if (freshVault) {
          const restoredCleared = Number((Number(freshVault.clearedBalanceUsd) + refundUsd).toFixed(3));
          await tx.creatorVault.update({
            where: { id: freshVault.id },
            data: {
              clearedBalanceUsd: restoredCleared,
              isEligibleForPayout: restoredCleared >= MIN_PAYOUT_THRESHOLD_USD,
            },
          });
        }

        if (reqRow.creatorVault?.userId) {
          await tx.notification
            .create({
              data: {
                userId: reqRow.creatorVault.userId,
                type: "SYSTEM",
                title: `↩️ Payout Request Returned ($${refundUsd.toFixed(2)} USD)`,
                message: `Your payout request of $${refundUsd.toFixed(2)} USD was returned to your Cleared Vault. Reason: ${rejectReason}`,
                actionTaken: "Returned to Cleared Vault",
                isAppealable: false,
              },
            })
            .catch(() => {});
        }
      });

      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Super Admin",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "PAYOUT_DISPATCHED",
        targetType: "PAYOUT_REQUEST",
        targetId: reqRow.id,
        targetTitle: `@${username}`,
        details: `Rejected payout request ($${refundUsd.toFixed(2)} USD) and refunded back to @${username}'s Cleared Vault. Reason: ${rejectReason}`,
        reason: rejectReason,
      });

      return NextResponse.json({
        success: true,
        message: `Returned $${refundUsd.toFixed(2)} USD back to @${username}'s Cleared Vault.`,
      });
    }

    // =========================================================================
    // 16. ADMIN SUBSCRIPTION OVERRIDE (CANCEL / CHANGE TIER)
    // =========================================================================
    if (action === "UPDATE_USER_MEMBERSHIP" && userId) {
      if (session?.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { success: false, message: "Only Super Admins can alter user subscriptions." },
          { status: 403 }
        );
      }

      const targetUser = await prisma.user.findUnique({ where: { id: userId } });
      if (!targetUser) {
        return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
      }

      const PAID_TIERS = ["READER", "SUPPORTER", "FORGE_PLUS", "FORGE_ELITE"] as const;
      type PaidTierType = (typeof PAID_TIERS)[number];
      const requestedTier = String(body.membershipTier || "FREE").toUpperCase();
      const mode = String(body.membershipAction || "SET_TIER").toUpperCase();

      if (requestedTier !== "FREE" && !PAID_TIERS.includes(requestedTier as PaidTierType)) {
        return NextResponse.json({ success: false, message: "Invalid membership tier." }, { status: 400 });
      }

      const isCancel = mode === "CANCEL" || requestedTier === "FREE";
      const existingMembership = await prisma.platformMembership.findUnique({
        where: { userId: targetUser.id },
      });
      const nextTier: PaidTierType = isCancel
        ? (existingMembership?.tier as PaidTierType) || "READER"
        : (requestedTier as PaidTierType);
      const nextStatus: "ACTIVE" | "CANCELED" = isCancel ? "CANCELED" : "ACTIVE";
      const nextPeriodEnd = isCancel
        ? new Date()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      const planMeta = !isCancel ? getMembershipPlanByTier(nextTier) : undefined;
      let creditedSparks = 0;
      let creditedPasses = 0;
      let creditedPromoCredits = 0;
      let updatedSparksBalance: number | undefined;

      const updatedMembership = await prisma.$transaction(async (tx) => {
        const promoIncrement = !isCancel && planMeta ? planMeta.promoCredits : 0;
        const membership = await tx.platformMembership.upsert({
          where: { userId: targetUser.id },
          create: {
            userId: targetUser.id,
            tier: nextTier,
            status: nextStatus,
            currentPeriodEnd: nextPeriodEnd,
            monthlySparksStipend: !isCancel && planMeta ? planMeta.totalMonthlySparks : 0,
            promoCreditsBalance: promoIncrement,
          },
          update: {
            tier: nextTier,
            status: nextStatus,
            currentPeriodEnd: nextPeriodEnd,
            ...( !isCancel && planMeta ? { monthlySparksStipend: planMeta.totalMonthlySparks } : {} ),
            ...( promoIncrement > 0 ? { promoCreditsBalance: { increment: promoIncrement } } : {} ),
          },
        });
        creditedPromoCredits = promoIncrement;

        if (!isCancel && planMeta) {
          const wallet = await ensureSparksWallet(targetUser.id, tx);
          const newPurchased = wallet.purchasedSparks + planMeta.monthlyBaseSparks;
          const newBonus = wallet.bonusSparks + planMeta.monthlyBonusSparks;
          const newTotal = newPurchased + newBonus;

          const updatedWallet = await tx.sparksWallet.update({
            where: { id: wallet.id },
            data: {
              purchasedSparks: newPurchased,
              bonusSparks: newBonus,
              balanceSparks: newTotal,
            },
          });
          updatedSparksBalance = updatedWallet.balanceSparks;
          creditedSparks = planMeta.totalMonthlySparks;

          await tx.sparksTransaction.create({
            data: {
              walletId: wallet.id,
              amount: planMeta.totalMonthlySparks,
              purchasedUsed: planMeta.monthlyBaseSparks,
              bonusUsed: planMeta.monthlyBonusSparks,
              type: "MEMBERSHIP_STIPEND",
              status: "COMPLETED",
              idempotencyKey: `admin_tier_${targetUser.id}_${nextTier}_${Date.now()}`,
              referenceId: session?.id || "SUPER_ADMIN",
              note: `Admin assigned ${planMeta.name} (${planMeta.monthlyBaseSparks} + ${planMeta.monthlyBonusSparks} bonus Sparks)`,
            },
          });

          if (planMeta.chapterPasses > 0) {
            await grantMonthlyChapterPasses(
              tx,
              targetUser.id,
              planMeta.tier,
              planMeta.chapterPasses,
              `admin_tier_${targetUser.id}_${nextTier}_${Date.now()}`,
              "MEMBERSHIP_SUBSCRIPTION"
            );
            creditedPasses = planMeta.chapterPasses;
          }
        }

        return membership;
      });

      await prisma.notification
        .create({
          data: {
            userId: targetUser.id,
            type: "SYSTEM",
            title: isCancel
              ? "Membership Subscription Cancelled"
              : `Membership Updated to ${nextTier.replace("_", " ")}`,
            message: isCancel
              ? "An administrator has cancelled your active membership. Your previously credited Sparks remain preserved."
              : `An administrator has updated your membership tier to ${nextTier.replace("_", " ")} (Active for 30 days). Credited ${creditedSparks.toLocaleString()} Sparks${creditedPasses > 0 ? `, ${creditedPasses} Chapter Passes` : ""}${creditedPromoCredits > 0 ? `, and ${creditedPromoCredits} Spotlight Credits` : ""}.`,
            actionTaken: isCancel ? "Subscription Cancelled" : `Tier Set: ${nextTier}`,
            isAppealable: false,
          },
        })
        .catch(() => {});

      await recordAuditLog({
        moderatorId: session?.id || "admin_master",
        moderatorName: session?.username || session?.name || "Super Admin",
        moderatorEmail: session?.email || "admin@ficforge.org",
        actionType: "USER_ROLE_CHANGE",
        targetType: "USER",
        targetId: targetUser.id,
        targetTitle: `@${targetUser.username}`,
        details: isCancel
          ? `Admin cancelled subscription for @${targetUser.username} (moved to FREE / CANCELED; Sparks preserved).`
          : `Admin updated @${targetUser.username} subscription to ${nextTier} (ACTIVE; +${creditedSparks} Sparks, +${creditedPasses} Chapter Passes, +${creditedPromoCredits} Spotlight Credits).`,
        reason: "Administrative subscription management",
      });

      return NextResponse.json({
        success: true,
        membershipTier: isCancel ? "FREE" : updatedMembership.tier,
        membershipStatus: updatedMembership.status,
        membershipPeriodEnd: updatedMembership.currentPeriodEnd?.toISOString() || null,
        sparksBalance: updatedSparksBalance,
        creditedSparks,
        creditedPasses,
        creditedPromoCredits,
        promoCreditsBalance: updatedMembership.promoCreditsBalance,
        message: isCancel
          ? `Cancelled subscription for @${targetUser.username} (moved to FREE).`
          : `Updated @${targetUser.username} subscription to ${nextTier} (+${creditedSparks} Sparks, +${creditedPasses} Passes, +${creditedPromoCredits} Spotlight Credits).`,
      });
    }

    return NextResponse.json({ success: false, message: "Unknown administrative action." }, { status: 400 });
  } catch (error: any) {
    console.error("Admin API POST error:", error);
    return NextResponse.json({ success: false, message: error?.message || "Failed to execute administrative action." }, { status: 500 });
  }
}
