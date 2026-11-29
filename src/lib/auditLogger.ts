import { prisma } from "@/lib/prisma";
import { AuditActionType } from "@prisma/client";

export interface CreateAuditLogParams {
  moderatorId?: string;
  moderatorName?: string;
  moderatorEmail?: string;
  actionType: AuditActionType;
  targetType: string;
  targetId: string;
  targetTitle?: string;
  details: string;
  reason?: string;
  ipAddress?: string;
}

/**
 * Record an immutable, append-only staff moderation audit log in Neon PostgreSQL.
 * These records track moderator identity, exact timestamp, action type, and policy reasoning.
 */
export async function recordAuditLog(params: CreateAuditLogParams) {
  try {
    return await prisma.moderationAuditLog.create({
      data: {
        moderatorId: params.moderatorId || "SYSTEM",
        moderatorName: params.moderatorName || "FicForge Staff",
        moderatorEmail: params.moderatorEmail || "admin@ficforge.org",
        actionType: params.actionType,
        targetType: params.targetType,
        targetId: params.targetId,
        targetTitle: params.targetTitle,
        details: params.details,
        reason: params.reason,
        ipAddress: params.ipAddress || "127.0.0.1",
      },
    });
  } catch (err) {
    console.error("Failed to write to immutable audit log:", err);
    return null;
  }
}
