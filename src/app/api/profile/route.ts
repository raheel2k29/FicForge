import { NextResponse } from "next/server";
import { getServerSession, setServerSessionCookie } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { mapDbTierToSessionTier } from "@/lib/commerce";

const MAX_DATA_URL_LENGTH = 700_000;

function sanitizeOptionalString(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function validateImageField(val: unknown, label: string): { ok: true; value: string | null } | { ok: false; error: string } {
  if (val === null || val === undefined || val === "") {
    return { ok: true, value: null };
  }
  if (typeof val !== "string") {
    return { ok: false, error: `${label} must be a valid URL or uploaded image.` };
  }
  const trimmed = val.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.startsWith("data:image/")) {
    if (trimmed.length > MAX_DATA_URL_LENGTH) {
      return { ok: false, error: `${label} image is too large. Please choose a smaller image.` };
    }
    return { ok: true, value: trimmed };
  }
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return { ok: true, value: trimmed.slice(0, 1000) };
  }
  return { ok: false, error: `${label} must start with https://, http://, or be an uploaded image.` };
}

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: session.id },
      include: { profile: true, membership: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const activeMembership =
      dbUser.membership && dbUser.membership.status === "ACTIVE"
        ? dbUser.membership.tier
        : "FREE";

    return NextResponse.json({
      profile: {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email,
        role: dbUser.role,
        displayName: dbUser.profile?.displayName || session.name || dbUser.username,
        avatarUrl: dbUser.profile?.avatarUrl || "",
        bannerUrl: dbUser.profile?.bannerUrl || "",
        bio: dbUser.profile?.bio || "",
        twitter: dbUser.profile?.twitter || "",
        discord: dbUser.profile?.discord || "",
        patreonUrl: dbUser.profile?.patreonUrl || "",
        kofiUrl: dbUser.profile?.kofiUrl || "",
        website: dbUser.profile?.website || "",
        membershipPlan: activeMembership,
        membershipTier:
          dbUser.membership && dbUser.membership.status === "ACTIVE"
            ? mapDbTierToSessionTier(dbUser.membership.tier)
            : "FREE",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load profile" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: session.id },
      include: { profile: true, membership: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const rawDisplayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    if (!rawDisplayName || rawDisplayName.length < 2 || rawDisplayName.length > 60) {
      return NextResponse.json(
        { error: "Display Name must be between 2 and 60 characters." },
        { status: 400 }
      );
    }

    let nextUsername = dbUser.username;
    if (typeof body.username === "string") {
      const cleaned = body.username.trim().replace(/^@+/, "").toLowerCase();
      if (!/^[a-z0-9_-]{3,30}$/.test(cleaned)) {
        return NextResponse.json(
          { error: "Username must be 3-30 characters (lowercase letters, numbers, _ or -)." },
          { status: 400 }
        );
      }
      if (cleaned !== dbUser.username) {
        const existing = await prisma.user.findUnique({ where: { username: cleaned } });
        if (existing && existing.id !== dbUser.id) {
          return NextResponse.json(
            { error: "That username is already taken. Please choose another." },
            { status: 409 }
          );
        }
        nextUsername = cleaned;
      }
    }

    const avatarCheck = validateImageField(body.avatarUrl, "Avatar");
    if (!avatarCheck.ok) {
      return NextResponse.json({ error: avatarCheck.error }, { status: 400 });
    }

    const bannerCheck = validateImageField(body.bannerUrl, "Banner");
    if (!bannerCheck.ok) {
      return NextResponse.json({ error: bannerCheck.error }, { status: 400 });
    }

    const bio = sanitizeOptionalString(body.bio, 1000);
    const twitter = sanitizeOptionalString(body.twitter, 120);
    const discord = sanitizeOptionalString(body.discord, 120);
    const patreonUrl = sanitizeOptionalString(body.patreonUrl, 240);
    const kofiUrl = sanitizeOptionalString(body.kofiUrl, 240);
    const website = sanitizeOptionalString(body.website, 240);

    const [, updatedProfile] = await prisma.$transaction([
      prisma.user.update({
        where: { id: dbUser.id },
        data: { username: nextUsername },
      }),
      prisma.profile.upsert({
        where: { userId: dbUser.id },
        create: {
          userId: dbUser.id,
          displayName: rawDisplayName,
          avatarUrl: avatarCheck.value,
          bannerUrl: bannerCheck.value,
          bio,
          twitter,
          discord,
          patreonUrl,
          kofiUrl,
          website,
        },
        update: {
          displayName: rawDisplayName,
          avatarUrl: avatarCheck.value,
          bannerUrl: bannerCheck.value,
          bio,
          twitter,
          discord,
          patreonUrl,
          kofiUrl,
          website,
        },
      }),
    ]);

    const activeMembership =
      dbUser.membership && dbUser.membership.status === "ACTIVE"
        ? dbUser.membership.tier
        : "FREE";
    const liveTier =
      dbUser.membership && dbUser.membership.status === "ACTIVE"
        ? mapDbTierToSessionTier(dbUser.membership.tier)
        : "FREE";

    await setServerSessionCookie({
      ...session,
      id: dbUser.id,
      username: nextUsername,
      name: updatedProfile.displayName,
      avatarUrl: updatedProfile.avatarUrl || undefined,
      membershipPlan: activeMembership,
      membershipTier: liveTier,
    });

    return NextResponse.json({
      success: true,
      profile: {
        id: dbUser.id,
        username: nextUsername,
        email: dbUser.email,
        role: dbUser.role,
        displayName: updatedProfile.displayName,
        avatarUrl: updatedProfile.avatarUrl || "",
        bannerUrl: updatedProfile.bannerUrl || "",
        bio: updatedProfile.bio || "",
        twitter: updatedProfile.twitter || "",
        discord: updatedProfile.discord || "",
        patreonUrl: updatedProfile.patreonUrl || "",
        kofiUrl: updatedProfile.kofiUrl || "",
        website: updatedProfile.website || "",
        membershipPlan: activeMembership,
        membershipTier: liveTier,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update profile" },
      { status: 500 }
    );
  }
}
