import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setServerSessionCookie, SessionPayload, isStaffRole } from "@/lib/session";
import { mapDbTierToSessionTier } from "@/lib/commerce";
import { hashPassword, verifyPassword, verifyMasterKey } from "@/lib/password";
import { sendFicForgeEmail } from "@/lib/mailer";
import { welcomeAccountTemplate } from "@/lib/emailTemplates";
import { recordAuditLog } from "@/lib/auditLogger";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email, username, adminKey, password, isDemo, isAdmin, isRegister } = body;

    let targetEmail = email?.trim() || "";
    let targetUsername = username?.trim() || "";
    const targetRole: SessionPayload["role"] = "USER";

    // Handle Verified Staff / Admin Portal Login (/admin/login)
    if (isAdmin) {
      const identifier = (adminKey || targetEmail || targetUsername || "").trim();
      const secretInput = typeof password === "string" ? password : "";

      if (!identifier || !secretInput) {
        return NextResponse.json(
          { success: false, message: "Staff Email / Admin ID and Master Security Key are required." },
          { status: 400 }
        );
      }

      const configuredAdminEmail = (process.env.ADMIN_EMAIL || "admin@ficforge.org").trim().toLowerCase();
      const envMasterKey = process.env.ADMIN_MASTER_KEY;

      const staffUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: identifier, mode: "insensitive" } },
            { username: { equals: identifier, mode: "insensitive" } },
          ],
        },
        include: { profile: true, wallet: true, membership: true },
      });

      const identifierLower = identifier.toLowerCase();
      const matchesDefaultAdminId =
        identifierLower === configuredAdminEmail ||
        identifierLower === "direct@ficforge.org" ||
        identifierLower === "admin@ficforge.org" ||
        identifierLower === "admin_forge";

      const isAuthorizedAccount = Boolean(
        (staffUser && isStaffRole(staffUser.role)) || matchesDefaultAdminId
      );

      if (!isAuthorizedAccount) {
        return NextResponse.json(
          { success: false, message: "Invalid Staff ID or unauthorized account." },
          { status: 401 }
        );
      }

      const hasAnyConfiguredSecret = Boolean(envMasterKey || staffUser?.passwordHash);
      if (!hasAnyConfiguredSecret) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Admin security credentials are not initialized on the server. Configure ADMIN_MASTER_KEY or User.passwordHash.",
          },
          { status: 503 }
        );
      }

      const validPassword =
        (envMasterKey ? verifyMasterKey(secretInput, envMasterKey) : false) ||
        (staffUser?.passwordHash ? verifyPassword(secretInput, staffUser.passwordHash) : false);

      if (!validPassword) {
        return NextResponse.json(
          { success: false, message: "Invalid Admin ID or Master Security Key." },
          { status: 401 }
        );
      }

      if (staffUser && staffUser.suspendedUntil && staffUser.suspendedUntil > new Date()) {
        return NextResponse.json(
          { success: false, message: "This staff account is currently suspended." },
          { status: 403 }
        );
      }

      let resolvedStaff = staffUser;
      if (!resolvedStaff) {
        resolvedStaff = await prisma.user.create({
          data: {
            email: configuredAdminEmail,
            username: "admin_forge",
            role: "SUPER_ADMIN",
            isVerified: true,
            profile: {
              create: {
                displayName: "FicForge Staff Admin",
                bio: "FicForge System Operations & Trust & Safety Administrator",
                avatarUrl:
                  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
              },
            },
            wallet: {
              create: {
                balanceSparks: 9999,
                purchasedSparks: 9999,
                bonusSparks: 0,
                earnedSparks: 0,
              },
            },
          },
          include: { profile: true, wallet: true, membership: true },
        });
      }

      const adminSparks = resolvedStaff.wallet
        ? resolvedStaff.wallet.purchasedSparks + resolvedStaff.wallet.bonusSparks
        : 9999;

      const adminSession: SessionPayload = {
        id: resolvedStaff.id,
        name: resolvedStaff.profile?.displayName || "FicForge Staff Admin",
        username: resolvedStaff.username,
        email: resolvedStaff.email,
        role: isStaffRole(resolvedStaff.role) ? (resolvedStaff.role as any) : "SUPER_ADMIN",
        avatarUrl:
          resolvedStaff.profile?.avatarUrl ||
          "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
        sparksBalance: adminSparks,
        membershipTier: "ELITE",
        membershipPlan:
          resolvedStaff.membership && resolvedStaff.membership.status === "ACTIVE"
            ? resolvedStaff.membership.tier
            : "FREE",
      };

      await setServerSessionCookie(adminSession);

      return NextResponse.json({
        success: true,
        user: adminSession,
        message: "Authenticated successfully with encrypted HTTP-only staff session.",
      });
    }

    // Standard, Demo, or Registration Flow
    let dbUser = null;

    if (isDemo) {
      targetEmail = "valerius@ficforge.org";
      targetUsername = "valerius_f";
      dbUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: targetEmail, mode: "insensitive" } },
            { username: { equals: targetUsername, mode: "insensitive" } },
          ],
        },
        include: { profile: true, wallet: true, membership: true },
      });

      if (!dbUser) {
        dbUser = await prisma.user.create({
          data: {
            email: targetEmail,
            username: targetUsername,
            role: "CREATOR",
            isVerified: true,
            profile: {
              create: {
                displayName: "Valerius Frost",
                bio: "Story author and avid fanfiction reader on FicForge.",
                avatarUrl:
                  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
              },
            },
            wallet: {
              create: {
                balanceSparks: 450,
                purchasedSparks: 250,
                bonusSparks: 200,
                earnedSparks: 0,
              },
            },
          },
          include: { profile: true, wallet: true, membership: true },
        });
      }
    } else if (isRegister) {
      const cleanEmail = targetEmail.toLowerCase();
      const cleanUsername = targetUsername.replace(/[^a-zA-Z0-9_]/g, "");
      const rawPassword = typeof password === "string" ? password : "";

      if (!cleanEmail || !cleanEmail.includes("@") || !cleanUsername || cleanUsername.length < 3) {
        return NextResponse.json(
          { success: false, message: "Valid email and username (min 3 characters, letters/numbers/underscore) are required." },
          { status: 400 }
        );
      }
      if (rawPassword.length < 8) {
        return NextResponse.json(
          { success: false, message: "Password must be at least 8 characters long." },
          { status: 400 }
        );
      }

      const existing = await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: cleanEmail, mode: "insensitive" } },
            { username: { equals: cleanUsername, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json(
          { success: false, message: "An account with this email or username already exists. Please sign in." },
          { status: 409 }
        );
      }

      const passwordHash = hashPassword(rawPassword);
      dbUser = await prisma.user.create({
        data: {
          email: cleanEmail,
          username: cleanUsername,
          passwordHash,
          role: "CREATOR",
          isVerified: true,
          profile: {
            create: {
              displayName: cleanUsername,
              bio: "Story author and reader on FicForge.",
              avatarUrl:
                "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            },
          },
          wallet: {
            create: {
              balanceSparks: 0,
              purchasedSparks: 0,
              bonusSparks: 0,
              earnedSparks: 0,
            },
          },
        },
        include: { profile: true, wallet: true, membership: true },
      });

      const welcomeTpl = welcomeAccountTemplate({ username: dbUser.username });
      sendFicForgeEmail({
        to: dbUser.email,
        subject: welcomeTpl.subject,
        html: welcomeTpl.html,
        text: welcomeTpl.text,
        sender: "SUPPORT",
        category: "AUTH",
        templateKey: "WELCOME_ACCOUNT",
        userId: dbUser.id,
        idempotencyKey: `welcome:${dbUser.id}`,
      }).catch(() => {});

      recordAuditLog({
        moderatorId: dbUser.id,
        moderatorName: dbUser.username,
        moderatorEmail: dbUser.email,
        actionType: "USER_REGISTERED" as any,
        targetType: "USER",
        targetId: dbUser.id,
        targetTitle: `@${dbUser.username}`,
        details: `New account registered: @${dbUser.username} (${dbUser.email})`,
      }).catch(() => {});
    } else {
      // Standard Sign In — strict identifier + password verification
      const identifier = (targetEmail || targetUsername || "").trim().replace(/^@/, "");
      const rawPassword = typeof password === "string" ? password : "";

      if (!identifier || !rawPassword) {
        return NextResponse.json(
          { success: false, message: "Email/username and password are required." },
          { status: 400 }
        );
      }

      dbUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: identifier, mode: "insensitive" } },
            { username: { equals: identifier, mode: "insensitive" } },
          ],
        },
        include: { profile: true, wallet: true, membership: true },
      });

      if (!dbUser) {
        return NextResponse.json(
          { success: false, message: "Invalid email/username or password." },
          { status: 401 }
        );
      }

      if (isStaffRole(dbUser.role)) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Staff and Administrator accounts cannot sign in here. Please authenticate at /admin/login with your Security Key.",
          },
          { status: 403 }
        );
      }

      if (!dbUser.passwordHash) {
        return NextResponse.json(
          {
            success: false,
            message:
              "This account does not have a password set yet. Please use Forgot Password on /reset-password to set one.",
          },
          { status: 401 }
        );
      }

      if (!verifyPassword(rawPassword, dbUser.passwordHash)) {
        return NextResponse.json(
          { success: false, message: "Invalid email/username or password." },
          { status: 401 }
        );
      }
    }

    // Tiered Account Suspension Check (Full Login Lock)
    if (dbUser && dbUser.suspendedUntil && dbUser.suspendedUntil > new Date()) {
      const now = new Date();
      const msRemaining = dbUser.suspendedUntil.getTime() - now.getTime();
      const hoursRemaining = Math.ceil(msRemaining / (1000 * 60 * 60));
      const daysRemaining = Math.floor(hoursRemaining / 24);
      const durationText =
        daysRemaining > 0
          ? `${daysRemaining} day${daysRemaining > 1 ? "s" : ""} and ${hoursRemaining % 24} hour${hoursRemaining % 24 !== 1 ? "s" : ""}`
          : `${hoursRemaining} hour${hoursRemaining > 1 ? "s" : ""}`;

      const expiryFormatted = dbUser.suspendedUntil.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });

      return NextResponse.json(
        {
          success: false,
          isSuspended: true,
          suspendedUntil: dbUser.suspendedUntil.toISOString(),
          reason: dbUser.suspensionReason || "Violation of FicForge Community Safety Standards",
          message: `Your account is temporarily suspended for another ${durationText} (until ${expiryFormatted}). Reason: ${dbUser.suspensionReason || "Violation of FicForge Community Standards"}. Login access is locked.`,
        },
        { status: 403 }
      );
    }

    // Compute live Spendable Sparks & Membership from PostgreSQL (Creator Vault earnedSparks kept separate)
    const liveSparks = dbUser?.wallet
      ? dbUser.wallet.purchasedSparks + dbUser.wallet.bonusSparks
      : 450;

    const liveTier =
      dbUser?.membership && dbUser.membership.status === "ACTIVE"
        ? mapDbTierToSessionTier(dbUser.membership.tier)
        : "FREE";

    // Build session payload
    const sessionUser: SessionPayload = {
      id: dbUser?.id || `user-${Date.now()}`,
      name:
        dbUser?.profile?.displayName ||
        (targetUsername === "valerius_f" ? "Valerius Frost" : targetUsername),
      username: dbUser?.username || targetUsername,
      email: dbUser?.email || targetEmail,
      role: dbUser?.role ? (dbUser.role as any) : targetRole,
      avatarUrl:
        dbUser?.profile?.avatarUrl ||
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
      sparksBalance: liveSparks,
      membershipTier: liveTier,
      membershipPlan:
        dbUser?.membership && dbUser.membership.status === "ACTIVE"
          ? dbUser.membership.tier
          : "FREE",
    };

    // Encrypt & issue HTTP-only session cookie
    await setServerSessionCookie(sessionUser);

    return NextResponse.json({
      success: true,
      user: sessionUser,
      message: "Authenticated successfully with encrypted HTTP-only session.",
    });
  } catch (error: any) {
    console.error("Login API route error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to process login." },
      { status: 500 }
    );
  }
}
