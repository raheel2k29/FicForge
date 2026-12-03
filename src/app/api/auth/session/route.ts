import { NextResponse } from "next/server";
import { getServerSession, setServerSessionCookie } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { mapDbTierToSessionTier } from "@/lib/commerce";

export async function GET() {
  try {
    const session = await getServerSession();

    if (!session) {
      return NextResponse.json({
        authenticated: false,
        user: null,
      });
    }

    // Live reconciliation with Neon PostgreSQL database
    let dbUser = null;
    try {
      if (session.id) {
        dbUser = await prisma.user.findUnique({
          where: { id: session.id },
          include: { profile: true, wallet: true, membership: true },
        });
      }
      if (!dbUser && (session.username || session.email)) {
        dbUser = await prisma.user.findFirst({
          where: {
            OR: [
              { username: session.username },
              { email: session.email },
            ],
          },
          include: { profile: true, wallet: true, membership: true },
        });
      }
    } catch (dbErr) {
      console.warn("Session DB reconciliation warning:", dbErr);
    }

    let liveSession = session;
    if (dbUser) {
      // Check if user account is currently suspended
      if (dbUser.suspendedUntil && dbUser.suspendedUntil > new Date()) {
        return NextResponse.json({
          authenticated: false,
          isSuspended: true,
          suspendedUntil: dbUser.suspendedUntil.toISOString(),
          suspensionReason: dbUser.suspensionReason || "Violation of FicForge Community Safety Standards",
          user: null,
        });
      }

      const liveRole = dbUser.role as any;
      const liveSparks = dbUser.wallet
        ? dbUser.wallet.purchasedSparks + dbUser.wallet.bonusSparks + dbUser.wallet.earnedSparks
        : session.sparksBalance ?? 0;
      const liveMembershipPlan =
        dbUser.membership && dbUser.membership.status === "ACTIVE"
          ? dbUser.membership.tier
          : "FREE";
      const liveTier =
        dbUser.membership && dbUser.membership.status === "ACTIVE"
          ? mapDbTierToSessionTier(dbUser.membership.tier)
          : "FREE";

      liveSession = {
        ...session,
        id: dbUser.id,
        role: liveRole,
        username: dbUser.username,
        email: dbUser.email,
        name: dbUser.profile?.displayName || session.name || dbUser.username,
        avatarUrl: dbUser.profile?.avatarUrl || session.avatarUrl,
        sparksBalance: liveSparks,
        membershipTier: liveTier,
        membershipPlan: liveMembershipPlan,
        commentMutedUntil: dbUser.commentMutedUntil?.toISOString() || null,
        commentMuteReason: dbUser.commentMuteReason || null,
        commentMutedIndefinite: Boolean(dbUser.commentMutedIndefinite),
      };

      // If database role, sparks, or membership changed, re-issue encrypted session cookie
      if (
        liveRole !== session.role ||
        liveSparks !== session.sparksBalance ||
        liveTier !== session.membershipTier
      ) {
        await setServerSessionCookie(liveSession);
      }
    }

    return NextResponse.json({
      authenticated: true,
      user: liveSession,
    });
  } catch (error: any) {
    return NextResponse.json(
      { authenticated: false, user: null, error: error?.message },
      { status: 500 }
    );
  }
}
