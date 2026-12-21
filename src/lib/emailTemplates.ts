import { getAppBaseUrl } from "@/lib/mailer";

function esc(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ctaButton(label: string, href: string) {
  return `<div style="margin:24px 0 8px;">
    <a href="${href}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:linear-gradient(135deg,#f97316,#ea580c);color:#ffffff;font-weight:800;font-size:14px;text-decoration:none;">
      ${esc(label)} &rarr;
    </a>
  </div>`;
}

export function passwordResetTemplate(params: { username: string; resetUrl: string }) {
  return {
    subject: "Reset your FicForge password",
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Password Reset Request</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hi <strong>@${esc(params.username)}</strong>, we received a request to reset your FicForge account password.
      </p>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Click the button below to choose a new password. This link expires in <strong>1 hour</strong> and can only be used once.
      </p>
      ${ctaButton("Reset Password", params.resetUrl)}
      <p style="margin:18px 0 0;font-size:12px;color:#94a3b8;">
        If you didn&apos;t request this, you can safely ignore this email — your account remains secure.
      </p>
    `,
    text: `Reset your FicForge password: ${params.resetUrl} (expires in 1 hour).`,
  };
}

export function welcomeAccountTemplate(params: { username: string }) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `Welcome to FicForge, @${params.username}!`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Welcome to FicForge!</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Your account <strong>@${esc(params.username)}</strong> is ready. You can read stories, build your Library, collect achievement badges, support creators with Sparks, or publish your own serialized fiction.
      </p>
      ${ctaButton("Explore FicForge", `${baseUrl}/browse`)}
    `,
    text: `Welcome to FicForge, @${params.username}! Explore stories at ${baseUrl}/browse`,
  };
}

export function supportTicketCreatedUserTemplate(params: {
  requesterName: string;
  ticketNumber: string;
  subject: string;
  category: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `[${params.ticketNumber}] Support Ticket Received: ${params.subject}`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Support Ticket Received</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hi ${esc(params.requesterName)}, our support team has received your request and logged it under ticket <strong>${esc(params.ticketNumber)}</strong>.
      </p>
      <div style="background:#090f1d;border:1px solid #1e293b;border-radius:12px;padding:14px;margin:16px 0;font-size:13px;color:#cbd5e1;">
        <div><strong>Ticket ID:</strong> ${esc(params.ticketNumber)}</div>
        <div><strong>Category:</strong> ${esc(params.category)}</div>
        <div><strong>Subject:</strong> ${esc(params.subject)}</div>
      </div>
      ${ctaButton("View My Tickets", `${baseUrl}/support`)}
    `,
    text: `Support ticket ${params.ticketNumber} received: ${params.subject}. View at ${baseUrl}/support`,
  };
}

export function supportTicketStaffAlertTemplate(params: {
  ticketNumber: string;
  requesterName: string;
  requesterEmail: string;
  category: string;
  priority: string;
  subject: string;
  message: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `[${params.priority}] New Support Ticket ${params.ticketNumber}: ${params.subject}`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">New Support Ticket</h2>
      <div style="background:#090f1d;border:1px solid #1e293b;border-radius:12px;padding:14px;margin:12px 0;font-size:13px;color:#cbd5e1;">
        <div><strong>Ticket:</strong> ${esc(params.ticketNumber)}</div>
        <div><strong>From:</strong> ${esc(params.requesterName)} (${esc(params.requesterEmail)})</div>
        <div><strong>Category:</strong> ${esc(params.category)} &bull; <strong>Priority:</strong> ${esc(params.priority)}</div>
        <div><strong>Subject:</strong> ${esc(params.subject)}</div>
      </div>
      <p style="margin:12px 0;font-size:14px;line-height:1.6;color:#e2e8f0;white-space:pre-line;">${esc(params.message)}</p>
      ${ctaButton("Open Admin Support Desk", `${baseUrl}/admin`)}
    `,
    text: `New ticket ${params.ticketNumber} from ${params.requesterEmail}: ${params.subject}`,
  };
}

export function supportTicketReplyTemplate(params: {
  ticketNumber: string;
  subject: string;
  status: string;
  replyBody: string;
  staffName: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `[${params.ticketNumber}] Update on your support ticket (${params.status})`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Support Team Response</h2>
      <p style="margin:0 0 12px;font-size:14px;color:#cbd5e1;">
        <strong>${esc(params.staffName)}</strong> replied to ticket <strong>${esc(params.ticketNumber)}</strong> (${esc(params.subject)}):
      </p>
      <div style="background:#090f1d;border:1px solid #1e293b;border-radius:12px;padding:16px;margin:14px 0;font-size:14px;line-height:1.6;color:#f8fafc;white-space:pre-line;">
        ${esc(params.replyBody)}
      </div>
      <p style="margin:8px 0 0;font-size:12px;color:#94a3b8;">Current status: <strong>${esc(params.status)}</strong></p>
      ${ctaButton("Reply in Support Center", `${baseUrl}/support`)}
    `,
    text: `${params.staffName} replied to ${params.ticketNumber} (${params.status}): ${params.replyBody}`,
  };
}

export function newStoryFromFollowedTemplate(params: {
  authorName: string;
  storyTitle: string;
  storySlug: string;
  synopsis: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `New Story from ${params.authorName}: ${params.storyTitle}`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">New Story Published</h2>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        <strong>${esc(params.authorName)}</strong> just published a new story on FicForge: <strong>${esc(params.storyTitle)}</strong>.
      </p>
      <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#94a3b8;">${esc(params.synopsis.slice(0, 260))}</p>
      ${ctaButton("Start Reading", `${baseUrl}/story/${params.storySlug}`)}
    `,
    text: `${params.authorName} published "${params.storyTitle}": ${baseUrl}/story/${params.storySlug}`,
  };
}

export function newChapterDroppedTemplate(params: {
  authorName: string;
  storyTitle: string;
  storySlug: string;
  chapterTitle: string;
  chapterSlug: string;
  chapterNumber: number;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `New Chapter: ${params.storyTitle} — Ch. ${params.chapterNumber}`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">New Chapter Dropped</h2>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        <strong>${esc(params.authorName)}</strong> released <strong>Chapter ${params.chapterNumber}: ${esc(params.chapterTitle)}</strong> in <em>${esc(params.storyTitle)}</em>.
      </p>
      ${ctaButton("Read Chapter", `${baseUrl}/story/${params.storySlug}/${params.chapterSlug}`)}
    `,
    text: `New chapter in ${params.storyTitle}: ${baseUrl}/story/${params.storySlug}/${params.chapterSlug}`,
  };
}

export function savedChapterUnlockedTemplate(params: {
  storyTitle: string;
  storySlug: string;
  chapterTitle: string;
  chapterSlug: string;
  chapterNumber: number;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `Chapter ${params.chapterNumber} of "${params.storyTitle}" is now FREE to read!`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Saved Story Chapter Unlocked</h2>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        The next chapter of <strong>${esc(params.storyTitle)}</strong> (Chapter ${params.chapterNumber}: ${esc(params.chapterTitle)}) from your Library is now unlocked for free reading!
      </p>
      ${ctaButton("Continue Reading", `${baseUrl}/story/${params.storySlug}/${params.chapterSlug}`)}
    `,
    text: `Chapter ${params.chapterNumber} of ${params.storyTitle} is now unlocked: ${baseUrl}/story/${params.storySlug}/${params.chapterSlug}`,
  };
}

export function commentActivityTemplate(params: {
  kind: "REPLY" | "STORY_COMMENT";
  actorName: string;
  storyTitle: string;
  storySlug: string;
  chapterSlug: string;
  snippet: string;
}) {
  const baseUrl = getAppBaseUrl();
  const title = params.kind === "REPLY" ? "New Reply to Your Comment" : `New Comment on "${params.storyTitle}"`;
  return {
    subject: `${title} — ${params.actorName}`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">${esc(title)}</h2>
      <p style="margin:0 0 12px;font-size:14px;color:#cbd5e1;">
        <strong>${esc(params.actorName)}</strong> wrote on <em>${esc(params.storyTitle)}</em>:
      </p>
      <div style="background:#090f1d;border:1px solid #1e293b;border-radius:12px;padding:14px;margin:14px 0;font-size:13px;color:#e2e8f0;">
        ${esc(params.snippet.slice(0, 300))}
      </div>
      ${ctaButton("View Discussion", `${baseUrl}/story/${params.storySlug}/${params.chapterSlug}`)}
    `,
    text: `${params.actorName} commented on ${params.storyTitle}: ${baseUrl}/story/${params.storySlug}/${params.chapterSlug}`,
  };
}

export function paymentReceiptTemplate(params: {
  title: string;
  summary: string;
  amountText: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `FicForge Receipt: ${params.title}`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">${esc(params.title)}</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">${esc(params.summary)}</p>
      <div style="background:#090f1d;border:1px solid #1e293b;border-radius:12px;padding:14px;margin:14px 0;font-size:14px;color:#fbbf24;font-weight:700;">
        ${esc(params.amountText)}
      </div>
      ${ctaButton("Open Wallet", `${baseUrl}/wallet`)}
    `,
    text: `${params.title} — ${params.summary} (${params.amountText})`,
  };
}

export function creatorEarningsTemplate(params: {
  sparksAmount: number;
  usdCredit: string;
  sourceLabel: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `You earned +${params.sparksAmount} Sparks (${params.usdCredit}) on FicForge!`,
    html: `
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Creator Earnings Received</h2>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        ${esc(params.sourceLabel)}
      </p>
      <div style="background:#090f1d;border:1px solid #1e293b;border-radius:12px;padding:14px;margin:14px 0;font-size:14px;color:#34d399;font-weight:700;">
        +${params.sparksAmount} Sparks &bull; ${esc(params.usdCredit)} (82% Creator Share)
      </div>
      ${ctaButton("View Creator Vault", `${baseUrl}/creator-earnings`)}
    `,
    text: `You earned +${params.sparksAmount} Sparks (${params.usdCredit}): ${params.sourceLabel}`,
  };
}

export function moderationOrAdminAlertTemplate(params: {
  badge: string;
  title: string;
  details: string;
  ctaLabel?: string;
  ctaPath?: string;
}) {
  const baseUrl = getAppBaseUrl();
  return {
    subject: `[${params.badge}] ${params.title}`,
    html: `
      <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#ef444420;border:1px solid #ef444460;color:#fca5a5;font-size:11px;font-weight:800;text-transform:uppercase;margin-bottom:10px;">
        ${esc(params.badge)}
      </span>
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">${esc(params.title)}</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#cbd5e1;white-space:pre-line;">${esc(params.details)}</p>
      ${ctaButton(params.ctaLabel || "Open Admin Console", `${baseUrl}${params.ctaPath || "/admin"}`)}
    `,
    text: `[${params.badge}] ${params.title}: ${params.details}`,
  };
}
