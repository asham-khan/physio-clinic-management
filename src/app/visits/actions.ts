"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { nextVisitNumber } from "@/lib/visit-number";
import type { VisitStatus } from "@prisma/client";

const scheduleSchema = z.object({
  patientId: z.string().min(1, "Select a patient"),
  physioId: z.string().optional(),
  scheduledAt: z.string().min(1, "Pick a date and time"),
});

export async function createVisitAction(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const user = await requirePermission("visits.manage");

  const parsed = scheduleSchema.safeParse({
    patientId: formData.get("patientId"),
    physioId: formData.get("physioId")?.toString().trim() || undefined,
    scheduledAt: formData.get("scheduledAt"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const patient = await prisma.patient.findUnique({ where: { id: parsed.data.patientId } });
  if (!patient || patient.deletedAt) return { error: "Patient not found." };

  const visit = await prisma.$transaction(async (tx) => {
    const visitNumber = await nextVisitNumber(parsed.data.patientId, tx);
    return tx.visit.create({
      data: {
        patientId: parsed.data.patientId,
        visitNumber,
        scheduledAt: new Date(parsed.data.scheduledAt),
        physioId: parsed.data.physioId || patient.assignedPhysioId || undefined,
        createdById: user.id,
      },
    });
  });

  await logAudit(user.id, "visit", visit.id, "CREATE", {
    patientId: visit.patientId,
    visitNumber: visit.visitNumber,
    scheduledAt: visit.scheduledAt.toISOString(),
  });

  const dateParam = visit.scheduledAt.toISOString().slice(0, 10);
  redirect(`/visits?date=${dateParam}`);
}

async function updateVisitStatus(
  visitId: string,
  permission: "visits.checkInOut" | "visits.manage",
  newStatus: VisitStatus,
  extra?: { checkedInAt?: Date; checkedOutAt?: Date }
) {
  const user = await requirePermission(permission);
  const existing = await prisma.visit.findUnique({ where: { id: visitId } });
  if (!existing || existing.deletedAt) return;

  await prisma.visit.update({ where: { id: visitId }, data: { status: newStatus, ...extra } });
  await logAudit(user.id, "visit", visitId, "UPDATE", {
    before: existing.status,
    after: newStatus,
  });
}

export async function checkInVisitAction(visitId: string): Promise<void> {
  await updateVisitStatus(visitId, "visits.checkInOut", "CHECKED_IN", { checkedInAt: new Date() });
}

export async function checkOutVisitAction(visitId: string): Promise<void> {
  await updateVisitStatus(visitId, "visits.checkInOut", "COMPLETED", { checkedOutAt: new Date() });
}

export async function markNoShowAction(visitId: string): Promise<void> {
  await updateVisitStatus(visitId, "visits.manage", "NO_SHOW");
}

export async function cancelVisitAction(visitId: string): Promise<void> {
  await updateVisitStatus(visitId, "visits.manage", "CANCELLED");
}
