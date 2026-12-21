import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession, isStaffRole } from "@/lib/session";
import { resolveDbUser } from "@/lib/walletHelper";
import { recordAuditLog } from "@/lib/auditLogger";
import { FICFORGE_EMAILS, sendFicForgeEmail } from "@/lib/mailer";
import {
  supportTicketCreatedUserTemplate,
  supportTicketReplyTemplate,
  supportTicketStaffAlertTemplate,
} from "@/lib/emailTemplates";

const VALID_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
const VALID_CATEGORIES = [
  "ACCOUNT",
  "BILLING_SPARKS",
  "CREATOR_PAYOUTS",
  "BUG_REPORT",
  "CONTENT_SAFETY",
  "GENERAL",
] as const;
const VALID_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

let supportTablesEnsured = false;
async function ensureSupportTicketTables() {
  if (supportTablesEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "SupportTicket" (
        "id" TEXT NOT NULL,
        "ticketNumber" TEXT NOT NULL,
        "userId" TEXT,
        "requesterName" TEXT NOT NULL,
        "requesterEmail" TEXT NOT NULL,
        "category" TEXT NOT NULL DEFAULT 'GENERAL',
        "priority" TEXT NOT NULL DEFAULT 'NORMAL',
        "subject" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'OPEN',
        "assignedStaffName" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_ticketNumber_key" ON "SupportTicket"("ticketNumber");
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "SupportTicketMessage" (
        "id" TEXT NOT NULL,
        "ticketId" TEXT NOT NULL,
        "senderId" TEXT,
        "senderName" TEXT NOT NULL,
        "senderRole" TEXT NOT NULL DEFAULT 'USER',
        "isStaff" BOOLEAN NOT NULL DEFAULT false,
        "body" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "SupportTicketMessage_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "SupportTicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);
    supportTablesEnsured = true;
  } catch (e) {
    console.warn("ensureSupportTicketTables warning:", e);
  }
}

export async function GET(req: NextRequest) {
  try {
    await ensureSupportTicketTables();
    const session = await getServerSession();
    const { searchParams } = new URL(req.url);
    const scope = String(searchParams.get("scope") || "user").toLowerCase();

    if (scope === "staff") {
      if (!session || !isStaffRole(session.role)) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Staff privileges required." },
          { status: 403 }
        );
      }

      const dbStaff = await prisma.user.findUnique({
        where: { id: session.id },
        select: { id: true, role: true },
      });
      if (!dbStaff || !isStaffRole(dbStaff.role)) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Staff privileges revoked." },
          { status: 403 }
        );
      }

      const tickets = await prisma.supportTicket.findMany({
        include: {
          messages: { orderBy: { createdAt: "asc" } },
          user: { select: { id: true, username: true, email: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 100,
      });

      return NextResponse.json({
        success: true,
        tickets: tickets.map((t) => ({
          ...t,
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
          messages: t.messages.map((m) => ({
            ...m,
            createdAt: m.createdAt.toISOString(),
          })),
        })),
      });
    }

    if (!session) {
      return NextResponse.json({ success: true, tickets: [] });
    }

    const dbUser = await resolveDbUser(session);
    if (!dbUser) {
      return NextResponse.json({ success: true, tickets: [] });
    }

    const tickets = await prisma.supportTicket.findMany({
      where: {
        OR: [{ userId: dbUser.id }, { requesterEmail: dbUser.email }],
      },
      include: {
        messages: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });

    return NextResponse.json({
      success: true,
      tickets: tickets.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
        messages: t.messages.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
        })),
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to load support tickets." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSupportTicketTables();
    const session = await getServerSession();
    const dbUser = session ? await resolveDbUser(session) : null;
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "CREATE_TICKET").toUpperCase();

    if (action === "CREATE_TICKET") {
      const requesterName = String(
        body.name || dbUser?.username || session?.name || "FicForge Reader"
      ).trim();
      const requesterEmail = String(body.email || dbUser?.email || "").trim().toLowerCase();
      const subject = String(body.subject || "").trim().slice(0, 140);
      const message = String(body.message || "").trim();
      const rawCat = String(body.category || "GENERAL").toUpperCase();
      const rawPri = String(body.priority || "NORMAL").toUpperCase();

      const category = VALID_CATEGORIES.includes(rawCat as any) ? rawCat : "GENERAL";
      const priority = VALID_PRIORITIES.includes(rawPri as any) ? rawPri : "NORMAL";

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requesterEmail)) {
        return NextResponse.json(
          { success: false, message: "Please provide a valid email address." },
          { status: 400 }
        );
      }
      if (!subject || !message) {
        return NextResponse.json(
          { success: false, message: "Subject and message are required." },
          { status: 400 }
        );
      }

      const ticketNumber = `FF-SUP-${Math.floor(100000 + Math.random() * 900000)}`;

      const created = await prisma.supportTicket.create({
        data: {
          ticketNumber,
          userId: dbUser?.id || null,
          requesterName,
          requesterEmail,
          category,
          priority,
          subject,
          status: "OPEN",
          messages: {
            create: {
              senderId: dbUser?.id || null,
              senderName: requesterName,
              senderRole: "USER",
              isStaff: false,
              body: message,
            },
          },
        },
        include: {
          messages: { orderBy: { createdAt: "asc" } },
        },
      });

      // Notify Super Admins & Moderators
      const staffUsers = await prisma.user.findMany({
        where: { role: { in: ["SUPER_ADMIN", "MODERATOR"] } },
        select: { id: true },
        take: 10,
      });
      await Promise.all(
        staffUsers.map((st) =>
          prisma.notification
            .create({
              data: {
                userId: st.id,
                type: "SYSTEM",
                title: `🎫 New Support Ticket #${ticketNumber}`,
                message: `${requesterName} (${category}): "${subject}"`,
                actionTaken: "Open in Admin Tickets",
                isAppealable: false,
              },
            })
            .catch(() => {})
        )
      );

      // Email confirmation to user & alert to support@ / moderation@
      const userTpl = supportTicketCreatedUserTemplate({
        requesterName,
        ticketNumber,
        subject,
        category,
      });
      const staffTpl = supportTicketStaffAlertTemplate({
        ticketNumber,
        requesterName,
        requesterEmail,
        category,
        priority,
        subject,
        message,
      });
      const staffIntakeEmail =
        category === "CONTENT_SAFETY" ? FICFORGE_EMAILS.MODERATION : FICFORGE_EMAILS.SUPPORT;
      await Promise.allSettled([
        sendFicForgeEmail({
          to: requesterEmail,
          subject: userTpl.subject,
          html: userTpl.html,
          text: userTpl.text,
          sender: "SUPPORT",
          category: "SUPPORT",
          templateKey: "SUPPORT_TICKET_CREATED_USER",
          userId: dbUser?.id || null,
          idempotencyKey: `ticket-created-user:${created.id}`,
        }),
        sendFicForgeEmail({
          to: staffIntakeEmail,
          subject: staffTpl.subject,
          html: staffTpl.html,
          text: staffTpl.text,
          sender: category === "CONTENT_SAFETY" ? "MODERATION" : "SUPPORT",
          replyTo: requesterEmail,
          category: "SUPPORT",
          templateKey: "SUPPORT_TICKET_CREATED_STAFF",
          idempotencyKey: `ticket-created-staff:${created.id}`,
        }),
      ]);

      return NextResponse.json({
        success: true,
        ticket: {
          ...created,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
          messages: created.messages.map((m) => ({
            ...m,
            createdAt: m.createdAt.toISOString(),
          })),
        },
        message: `Support ticket #${ticketNumber} submitted! Our team will respond shortly.`,
      });
    }

    if (action === "REPLY_TICKET") {
      if (!session || !dbUser) {
        return NextResponse.json(
          { success: false, message: "Please sign in to reply to a ticket." },
          { status: 401 }
        );
      }

      const ticketId = String(body.ticketId || "").trim();
      const replyText = String(body.message || "").trim();
      if (!ticketId || !replyText) {
        return NextResponse.json(
          { success: false, message: "Ticket ID and reply message are required." },
          { status: 400 }
        );
      }

      const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
      if (!ticket) {
        return NextResponse.json({ success: false, message: "Ticket not found." }, { status: 404 });
      }

      const staffCheck = isStaffRole(dbUser.role);
      const isOwner = ticket.userId === dbUser.id || ticket.requesterEmail === dbUser.email;

      if (!staffCheck && !isOwner) {
        return NextResponse.json(
          { success: false, message: "Forbidden: You cannot reply to this ticket." },
          { status: 403 }
        );
      }

      const nextStatus = staffCheck
        ? ticket.status === "OPEN"
          ? "IN_PROGRESS"
          : ticket.status
        : ticket.status === "RESOLVED" || ticket.status === "CLOSED"
        ? "OPEN"
        : ticket.status;

      const [newMsg] = await prisma.$transaction([
        prisma.supportTicketMessage.create({
          data: {
            ticketId: ticket.id,
            senderId: dbUser.id,
            senderName: dbUser.username,
            senderRole: staffCheck ? dbUser.role : "USER",
            isStaff: staffCheck,
            body: replyText,
          },
        }),
        prisma.supportTicket.update({
          where: { id: ticket.id },
          data: {
            status: nextStatus,
            ...(staffCheck ? { assignedStaffName: dbUser.username } : {}),
          },
        }),
      ]);

      if (staffCheck) {
        if (ticket.userId) {
          await prisma.notification
            .create({
              data: {
                userId: ticket.userId,
                type: "SYSTEM",
                title: `💬 Support Reply on #${ticket.ticketNumber}`,
                message: `@${dbUser.username} replied to "${ticket.subject}": ${replyText.slice(0, 100)}`,
                actionTaken: `Status: ${nextStatus}`,
                isAppealable: false,
              },
            })
            .catch(() => {});
        }
        const replyTpl = supportTicketReplyTemplate({
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          status: nextStatus,
          replyBody: replyText,
          staffName: `@${dbUser.username}`,
        });
        await sendFicForgeEmail({
          to: ticket.requesterEmail,
          subject: replyTpl.subject,
          html: replyTpl.html,
          text: replyTpl.text,
          sender: "SUPPORT",
          category: "SUPPORT",
          templateKey: "SUPPORT_TICKET_REPLY",
          userId: ticket.userId,
          idempotencyKey: `ticket-reply:${newMsg.id}`,
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        reply: { ...newMsg, createdAt: newMsg.createdAt.toISOString() },
        status: nextStatus,
        message: "Reply posted.",
      });
    }

    if (action === "UPDATE_STATUS") {
      if (!session || !dbUser || !isStaffRole(dbUser.role)) {
        return NextResponse.json(
          { success: false, message: "Forbidden: Staff privileges required." },
          { status: 403 }
        );
      }

      const ticketId = String(body.ticketId || "").trim();
      const nextStatus = String(body.status || "").toUpperCase();
      if (!ticketId || !VALID_STATUSES.includes(nextStatus as any)) {
        return NextResponse.json({ success: false, message: "Invalid ticket or status." }, { status: 400 });
      }

      const updated = await prisma.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: nextStatus,
          assignedStaffName: dbUser.username,
        },
      });

      if (updated.userId) {
        await prisma.notification
          .create({
            data: {
              userId: updated.userId,
              type: "SYSTEM",
              title: `🎫 Ticket #${updated.ticketNumber} Marked ${nextStatus}`,
              message: `Staff member @${dbUser.username} updated your support ticket "${updated.subject}" to ${nextStatus}.`,
              actionTaken: `Status: ${nextStatus}`,
              isAppealable: false,
            },
          })
          .catch(() => {});
      }

      await recordAuditLog({
        moderatorId: dbUser.id,
        moderatorName: dbUser.username,
        moderatorEmail: dbUser.email,
        actionType: "USER_ROLE_CHANGE",
        targetType: "SUPPORT_TICKET",
        targetId: updated.id,
        targetTitle: `#${updated.ticketNumber}`,
        details: `Support ticket #${updated.ticketNumber} status updated to ${nextStatus}.`,
        reason: "Staff support queue management",
      });

      return NextResponse.json({
        success: true,
        status: updated.status,
        message: `Ticket #${updated.ticketNumber} updated to ${nextStatus}.`,
      });
    }

    return NextResponse.json({ success: false, message: "Unknown support action." }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Support ticket operation failed." },
      { status: 500 }
    );
  }
}
