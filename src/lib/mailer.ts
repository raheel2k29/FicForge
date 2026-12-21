import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";

export const FICFORGE_EMAILS = {
  DIRECT: (process.env.EMAIL_DIRECT || "direct@ficforge.org").trim(),
  ADMIN: (process.env.EMAIL_ADMIN || "admin@ficforge.org").trim(),
  SUPPORT: (process.env.EMAIL_SUPPORT || "support@ficforge.org").trim(),
  MODERATION: (process.env.EMAIL_MODERATION || "moderation@ficforge.org").trim(),
} as const;

export type SenderRole = "DIRECT" | "ADMIN" | "SUPPORT" | "MODERATION";
export type EmailCategory =
  | "AUTH"
  | "SUPPORT"
  | "READER"
  | "CREATOR"
  | "MODERATION"
  | "ADMIN"
  | "FINANCE";

export type EmailPreferenceKey =
  | "notifyNewStoryFromFollowed"
  | "notifyChapterUnlock"
  | "notifyCommentsAndReplies"
  | "notifySparksAndTips"
  | "notifyMarketingDigest";

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  sender?: SenderRole;
  replyTo?: string;
  category: EmailCategory;
  templateKey: string;
  userId?: string | null;
  idempotencyKey?: string;
  preferenceKey?: EmailPreferenceKey;
}

export function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL ||
    "https://ficforge.org"
  ).replace(/\/$/, "");
}

function getSmtpCredentials(sender: SenderRole) {
  const host = (process.env.SMTP_HOST || "smtp.porkbun.com").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = port === 465;

  const roleUserMap: Record<SenderRole, string | undefined> = {
    DIRECT: process.env.SMTP_DIRECT_USER,
    ADMIN: process.env.SMTP_ADMIN_USER,
    SUPPORT: process.env.SMTP_SUPPORT_USER,
    MODERATION: process.env.SMTP_MODERATION_USER,
  };
  const rolePassMap: Record<SenderRole, string | undefined> = {
    DIRECT: process.env.SMTP_DIRECT_PASS,
    ADMIN: process.env.SMTP_ADMIN_PASS,
    SUPPORT: process.env.SMTP_SUPPORT_PASS,
    MODERATION: process.env.SMTP_MODERATION_PASS,
  };

  const specificUser = roleUserMap[sender]?.trim();
  const specificPass = rolePassMap[sender]?.trim();
  const defaultUser = process.env.SMTP_USER?.trim();
  const defaultPass = process.env.SMTP_PASS?.trim();

  const authUser = specificUser || defaultUser || "";
  const authPass = specificPass || defaultPass || "";
  const desiredFrom = FICFORGE_EMAILS[sender];

  // Porkbun SMTP requires the authenticated mailbox as the envelope From when using a single shared SMTP login
  const fromAddress = specificUser ? desiredFrom : authUser || desiredFrom;

  return {
    host,
    port,
    secure,
    authUser,
    authPass,
    fromAddress,
    replyToAddress: desiredFrom,
    configured: Boolean(authUser && authPass),
  };
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_USER && process.env.SMTP_PASS) ||
      (process.env.SMTP_SUPPORT_USER && process.env.SMTP_SUPPORT_PASS) ||
      (process.env.SMTP_ADMIN_USER && process.env.SMTP_ADMIN_PASS) ||
      (process.env.SMTP_MODERATION_USER && process.env.SMTP_MODERATION_PASS) ||
      (process.env.SMTP_DIRECT_USER && process.env.SMTP_DIRECT_PASS)
  );
}

export function wrapFicForgeEmailHtml(params: {
  title: string;
  preheader?: string;
  bodyHtml: string;
  unsubscribeUrl?: string | null;
}) {
  const baseUrl = getAppBaseUrl();
  const unsubBlock = params.unsubscribeUrl
    ? `<p style="margin:12px 0 0;font-size:11px;color:#64748b;">
         Don&apos;t want these notifications?
         <a href="${params.unsubscribeUrl}" style="color:#f59e0b;text-decoration:underline;">Unsubscribe</a>
         or manage preferences in <a href="${baseUrl}/account#settings" style="color:#94a3b8;text-decoration:underline;">Account Settings</a>.
       </p>`
    : `<p style="margin:12px 0 0;font-size:11px;color:#64748b;">
         This is a transactional service email from FicForge.
       </p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${params.title}</title>
</head>
<body style="margin:0;padding:0;background-color:#050b16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  ${
    params.preheader
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${params.preheader}</div>`
      : ""
  }
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050b16;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#0f172a;border:1px solid #1e293b;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);border-bottom:1px solid #1e293b;">
              <a href="${baseUrl}" style="text-decoration:none;font-size:22px;font-weight:900;letter-spacing:-0.02em;color:#ffffff;">
                Fic<span style="color:#f97316;">Forge</span>
              </a>
              <span style="display:inline-block;margin-left:10px;padding:3px 8px;border-radius:999px;background-color:rgba(249,115,22,0.15);border:1px solid rgba(249,115,22,0.35);color:#fb923c;font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">
                Official Mail
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;background-color:#090f1d;border-top:1px solid #1e293b;font-size:12px;color:#94a3b8;line-height:1.5;">
              <p style="margin:0;">
                FicForge Platform &bull; Support: <a href="mailto:${FICFORGE_EMAILS.SUPPORT}" style="color:#fb923c;text-decoration:none;">${FICFORGE_EMAILS.SUPPORT}</a>
              </p>
              ${unsubBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendFicForgeEmail(options: SendEmailOptions): Promise<{
  ok: boolean;
  status: "SENT" | "SKIPPED_DUPLICATE" | "SKIPPED_PREFERENCE" | "SKIPPED_UNCONFIGURED" | "FAILED";
}> {
  const recipients = (Array.isArray(options.to) ? options.to : [options.to])
    .map((e) => e?.trim().toLowerCase())
    .filter((e): e is string => Boolean(e && e.includes("@")));

  if (recipients.length === 0) {
    return { ok: false, status: "FAILED" };
  }

  const toEmail = recipients.join(", ");
  const senderRole: SenderRole = options.sender || "SUPPORT";
  const creds = getSmtpCredentials(senderRole);

  // 1. Idempotency check
  if (options.idempotencyKey) {
    const existing = await prisma.emailLog.findUnique({
      where: { idempotencyKey: options.idempotencyKey },
      select: { id: true, status: true },
    });
    if (existing && existing.status === "SENT") {
      return { ok: true, status: "SKIPPED_DUPLICATE" };
    }
  }

  // 2. Check user email preferences if optional notification
  let unsubscribeUrl: string | null = null;
  if (options.userId) {
    try {
      const pref = await prisma.emailPreference.upsert({
        where: { userId: options.userId },
        create: { userId: options.userId },
        update: {},
      });
      if (options.preferenceKey && pref[options.preferenceKey] === false) {
        await prisma.emailLog.create({
          data: {
            userId: options.userId,
            toEmail,
            fromEmail: creds.fromAddress,
            category: options.category,
            templateKey: options.templateKey,
            idempotencyKey: options.idempotencyKey || null,
            subject: options.subject,
            status: "SKIPPED_PREFERENCE",
          },
        }).catch(() => null);
        return { ok: true, status: "SKIPPED_PREFERENCE" };
      }
      if (options.preferenceKey) {
        unsubscribeUrl = `${getAppBaseUrl()}/api/email-preferences?unsubscribe=${encodeURIComponent(pref.unsubscribeToken)}&key=${encodeURIComponent(options.preferenceKey)}`;
      }
    } catch {
      // Non-fatal if preference table fails
    }
  }

  const wrappedHtml = wrapFicForgeEmailHtml({
    title: options.subject,
    bodyHtml: options.html,
    unsubscribeUrl,
  });

  // 3. Skip gracefully if Porkbun SMTP credentials are not yet set in .env
  if (!creds.configured) {
    await prisma.emailLog.create({
      data: {
        userId: options.userId || null,
        toEmail,
        fromEmail: creds.fromAddress,
        category: options.category,
        templateKey: options.templateKey,
        idempotencyKey: options.idempotencyKey || null,
        subject: options.subject,
        status: "SKIPPED_UNCONFIGURED",
        errorMessage: "Porkbun SMTP credentials (SMTP_USER / SMTP_PASS) not yet configured in environment.",
      },
    }).catch(() => null);
    return { ok: false, status: "SKIPPED_UNCONFIGURED" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: creds.host,
      port: creds.port,
      secure: creds.secure,
      auth: {
        user: creds.authUser,
        pass: creds.authPass,
      },
    });

    await transporter.sendMail({
      from: `"FicForge" <${creds.fromAddress}>`,
      to: toEmail,
      replyTo: options.replyTo || creds.replyToAddress,
      subject: options.subject,
      html: wrappedHtml,
      text: options.text || options.subject,
    });

    await prisma.emailLog.create({
      data: {
        userId: options.userId || null,
        toEmail,
        fromEmail: creds.fromAddress,
        category: options.category,
        templateKey: options.templateKey,
        idempotencyKey: options.idempotencyKey || null,
        subject: options.subject,
        status: "SENT",
      },
    }).catch(() => null);

    return { ok: true, status: "SENT" };
  } catch (err: any) {
    const message = err?.message || "SMTP send error";
    console.error("Porkbun SMTP send failed:", message);
    await prisma.emailLog.create({
      data: {
        userId: options.userId || null,
        toEmail,
        fromEmail: creds.fromAddress,
        category: options.category,
        templateKey: options.templateKey,
        idempotencyKey: options.idempotencyKey || null,
        subject: options.subject,
        status: "FAILED",
        errorMessage: message,
      },
    }).catch(() => null);

    return { ok: false, status: "FAILED" };
  }
}

export async function getStaffRecipientEmails(
  target: "MODERATION" | "ADMIN" | "DIRECT"
): Promise<string[]> {
  const roles = target === "MODERATION" ? ["MODERATOR", "SUPER_ADMIN"] : ["SUPER_ADMIN"];
  const users = await prisma.user.findMany({
    where: {
      role: { in: roles as any },
      suspendedUntil: null,
    },
    select: { email: true },
    take: 15,
  }).catch(() => []);

  const set = new Set<string>(users.map((u) => u.email.toLowerCase()));
  if (target === "MODERATION") set.add(FICFORGE_EMAILS.MODERATION.toLowerCase());
  if (target === "ADMIN") set.add(FICFORGE_EMAILS.ADMIN.toLowerCase());
  if (target === "DIRECT") set.add(FICFORGE_EMAILS.DIRECT.toLowerCase());
  return Array.from(set);
}
