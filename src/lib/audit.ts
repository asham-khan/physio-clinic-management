import "server-only";
import { prisma } from "@/lib/prisma";
import type { AuditAction, Prisma } from "@prisma/client";

export async function logAudit(
  actorId: string,
  entityType: string,
  entityId: string,
  action: AuditAction,
  diff?: Prisma.InputJsonValue
): Promise<void> {
  await prisma.auditLog.create({
    data: { actorId, entityType, entityId, action, diff },
  });
}
