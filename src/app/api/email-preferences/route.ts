import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";
import { isSmtpConfigured } from "@/lib/mailer";

const PREF_KEYS = [
  "notifyNewStoryFromFollowed",
  "notifyChapterUnlock",
  "notifyCommentsAndReplies",
  "notifySparksAndTips",
  "notifyMarketingDigest",
] as const;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const unsubscribeToken = searchParams.get("unsubscribe");
    const key = searchParams.get("key") as (typeof PREF_KEYS)[number] | null;

    if (unsubscribeToken) {
      const pref = await prisma.emailPreference.findUnique({
        where: { unsubscribeToken },
      });
      if (!pref) {
        return new NextResponse("Invalid unsubscribe link.", { status: 404 });
      }
      if (key && PREF_KEYS.includes(key)) {
        await prisma.emailPreference.update({
          where: { id: pref.id },
          data: { [key]: false },
        });
      }
      return new NextResponse(
        `<!DOCTYPE html><html><body style="background:#050b16;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;"><div style="max-width:460px;padding:28px;border:1px solid #1e293b;border-radius:16px;background:#0f172a;text-align:center;"><h2 style="margin:0 0 10px;">Email Preference Updated</h2><p style="color:#94a3b8;font-size:14px;">You have been unsubscribed from that notification type. You can re-enable it anytime in Account Settings.</p><a href="/account#settings" style="display:inline-block;margin-top:14px;padding:10px 18px;border-radius:10px;background:#f97316;color:#fff;text-decoration:none;font-weight:700;">Manage Preferences</a></div></body></html>`,
        { status: 200, headers: { "Content-Type": "text/html" } }
      );
    }

    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
    }

    const preferences = await prisma.emailPreference.upsert({
      where: { userId: dbUser.id },
      create: { userId: dbUser.id },
      update: {},
    });

    return NextResponse.json(
      {
        success: true,
        preferences,
        smtpConfigured: isSmtpConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load email preferences." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const updateData: Record<string, boolean> = {};
    for (const k of PREF_KEYS) {
      if (typeof body[k] === "boolean") {
        updateData[k] = body[k];
      }
    }

    const preferences = await prisma.emailPreference.upsert({
      where: { userId: dbUser.id },
      create: { userId: dbUser.id, ...updateData },
      update: updateData,
    });

    return NextResponse.json({
      success: true,
      preferences,
      message: "Email notification preferences saved.",
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to update email preferences." },
      { status: 500 }
    );
  }
}
