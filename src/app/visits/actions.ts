"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { CLINICIAN_ROLES, hasPermission, isClinician } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { nextVisitNumber } from "@/lib/visit-number";
import { runOnce } from "@/lib/submission";
import type { User, VisitStatus } from "@prisma/client";

/** The chosen clinician must be an active Owner/Physio account. */
async function validClinicianId(id: string | undefined | null): Promise<string | null> {
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id } });
  return u && u.active && CLINICIAN_ROLES.includes(u.role) ? u.id : null;
}

/** Physios may only change visits they are the clinician on. */
function canChangeVisit(user: User, visit: { physioId: string | null }): boolean {
  return user.role !== "PHYSIO" || visit.physioId === user.id;
}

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

  if (parsed.data.physioId && !(await validClinicianId(parsed.data.physioId))) {
    return { error: "Pick a valid clinician." };
  }
  const physioId =
    parsed.data.physioId ||
    (await validClinicianId(patient.assignedPhysioId)) ||
    (isClinician(user.role) ? user.id : null);

  let created: { id: string; patientId: string; visitNumber: number; scheduledAt: Date } | undefined;
  const result = await runOnce(formData, user.id, async (tx) => {
    const visitNumber = await nextVisitNumber(parsed.data.patientId, tx);
    created = await tx.visit.create({
      data: {
        patientId: parsed.data.patientId,
        visitNumber,
        scheduledAt: new Date(parsed.data.scheduledAt),
        physioId,
        createdById: user.id,
      },
    });
    // Local (clinic) date, not UTC, so late-night bookings land on the right day.
    const d = created.scheduledAt;
    const dateParam = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return `/visits?date=${dateParam}`;
  });

  if (!result.replay && created) {
    await logAudit(user.id, "visit", created.id, "CREATE", {
      patientId: created.patientId,
      visitNumber: created.visitNumber,
      scheduledAt: created.scheduledAt.toISOString(),
    });
  }
  redirect(result.path);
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
  if (!canChangeVisit(user, existing)) return;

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

/**
 * Walk-in flow for clinicians: creates a visit for right now, already checked
 * in, with the current user as clinician (or the patient's assigned clinician
 * for non-clinician staff), then opens the note form.
 */
export async function startVisitNowAction(patientId: string, formData: FormData): Promise<void> {
  const user = await requirePermission("visits.manage");
  if (!hasPermission(user.role, "visits.checkInOut")) return;

  const patient = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!patient || patient.deletedAt) return;

  const physioId = isClinician(user.role) ? user.id : await validClinicianId(patient.assignedPhysioId);
  const now = new Date();

  let created: { id: string; visitNumber: number } | undefined;
  const result = await runOnce(formData, user.id, async (tx) => {
    const visitNumber = await nextVisitNumber(patientId, tx);
    const visit = await tx.visit.create({
      data: {
        patientId,
        visitNumber,
        scheduledAt: now,
        checkedInAt: now,
        status: "CHECKED_IN",
        physioId,
        createdById: user.id,
      },
    });
    created = visit;
    return hasPermission(user.role, "clinicalNotes.create") && canChangeVisit(user, visit)
      ? `/visits/${visit.id}/note`
      : `/visits/${visit.id}`;
  });

  if (!result.replay && created) {
    await logAudit(user.id, "visit", created.id, "CREATE", {
      patientId,
      visitNumber: created.visitNumber,
      startedNow: true,
      status: "CHECKED_IN",
    });
  }
  redirect(result.path);
}
