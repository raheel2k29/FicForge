import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { getAppBaseUrl, sendFicForgeEmail } from "@/lib/mailer";
import { passwordResetTemplate } from "@/lib/emailTemplates";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "REQUEST").toUpperCase();

    if (action === "REQUEST") {
      const identifier = String(body.identifier || "").trim();
      if (!identifier) {
        return NextResponse.json(
          { success: false, message: "Please enter your email address or username." },
          { status: 400 }
        );
      }

      const cleanIdentifier = identifier.replace(/^@/, "");
      const user = await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: cleanIdentifier, mode: "insensitive" } },
            { username: { equals: cleanIdentifier, mode: "insensitive" } },
          ],
        },
        select: { id: true, email: true, username: true },
      });

      if (user) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        // Invalidate older unused tokens for this user
        await prisma.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        });

        await prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
        });

        const resetUrl = `${getAppBaseUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
        const tpl = passwordResetTemplate({ username: user.username, resetUrl });

        await sendFicForgeEmail({
          to: user.email,
          subject: tpl.subject,
          html: tpl.html,
          text: tpl.text,
          sender: "SUPPORT",
          category: "AUTH",
          templateKey: "PASSWORD_RESET",
          userId: user.id,
        });
      }

      return NextResponse.json({
        success: true,
        message: "If an account matches that identifier, password reset instructions have been sent.",
      });
    }

    if (action === "CONFIRM") {
      const token = String(body.token || "").trim();
      const newPassword = String(body.newPassword || "");

      if (!token || newPassword.length < 8) {
        return NextResponse.json(
          { success: false, message: "Valid reset token and a password of at least 8 characters are required." },
          { status: 400 }
        );
      }

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
      });

      if (!record || record.usedAt || record.expiresAt < new Date()) {
        return NextResponse.json(
          { success: false, message: "This reset link is invalid or has expired. Please request a new one." },
          { status: 400 }
        );
      }

      const passwordHash = hashPassword(newPassword);
      await prisma.$transaction([
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash },
        }),
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        }),
      ]);

      return NextResponse.json({
        success: true,
        message: "Your password has been updated. You can now sign in.",
      });
    }

    return NextResponse.json({ success: false, message: "Unsupported action." }, { status: 400 });
  } catch (error: any) {
    console.error("Reset password API error:", error);
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to process password reset." },
      { status: 500 }
    );
  }
}
