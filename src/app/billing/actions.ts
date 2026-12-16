"use server";

import { redirect } from "next/navigation";
import type { PaymentMethod, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { editBlocker, needsReason, parseAmount, PAYMENT_METHODS } from "@/lib/billing";
import { NOTE_ALLOWED_STATUSES } from "@/lib/clinical-notes";
import { runOnce } from "@/lib/submission";

type State = { error?: string } | undefined;

function parseMethod(raw: FormDataEntryValue | null): PaymentMethod | null {
  const v = raw?.toString();
  return PAYMENT_METHODS.some((m) => m.value === v) ? (v as PaymentMethod) : null;
}

function text(raw: FormDataEntryValue | null, max = 300): string | undefined {
  const v = raw?.toString().trim();
  return v ? v.slice(0, max) : undefined;
}

/** Only allow redirects back to pages inside the app. */
function safeReturn(raw: FormDataEntryValue | null, fallback: string): string {
  const v = raw?.toString() ?? "";
  return /^\/(visits|patients)\/[A-Za-z0-9_-]+$/.test(v) ? v : fallback;
}

/** Physios record money only on their own visits; others on any. */
function visitBlocker(user: User, visit: { physioId: string | null; status: string; deletedAt: Date | null }) {
  if (visit.deletedAt) return "Visit not found.";
  if (user.role === "PHYSIO" && visit.physioId !== user.id) {
    return "Only the clinician for this visit can record its payment.";
  }
  if (!(NOTE_ALLOWED_STATUSES as readonly string[]).includes(visit.status)) {
    return "Start or check in the visit before recording its charge.";
  }
  return null;
}

/**
 * End-of-session form: the session's charge and/or what the patient paid now.
 * Either can be left empty (e.g. paid from advance, or pays later).
 */
export async function saveSessionBillingAction(visitId: string, _prev: State, formData: FormData): Promise<State> {
  const user = await requirePermission("payments.record");
  const visit = await prisma.visit.findUnique({ where: { id: visitId }, include: { charges: true } });
  if (!visit) return { error: "Visit not found." };
  const blocked = visitBlocker(user, visit);
  if (blocked) return { error: blocked };

  const chargeRaw = text(formData.get("charge"));
  const paidRaw = text(formData.get("paidNow"));
  const charge = chargeRaw ? parseAmount(chargeRaw) : null;
  const paid = paidRaw ? parseAmount(paidRaw) : null;
  if (chargeRaw && !charge) return { error: "Session charge must be an amount like 800 or 750.50." };
  if (paidRaw && !paid) return { error: "Amount paid must be an amount like 500 or 450.50." };
  if (paid && paid.isZero()) return { error: "Amount paid must be more than 0 (leave it empty if nothing was paid)." };
  if (!charge && !paid) return { error: "Enter the session charge, the amount paid, or both." };

  const method = paid ? parseMethod(formData.get("method")) : null;
  if (paid && !method) return { error: "Choose how the patient paid (Cash or Bank transfer)." };

  const existing = visit.charges[0];
  if (charge && existing && !existing.deletedAt) {
    return { error: "This session already has a charge. Use Edit next to it to change it." };
  }

  const ids: { chargeId?: string; paymentId?: string } = {};
  const once = await runOnce(formData, user.id, async (tx) => {
    let chargeId: string | undefined;
    if (charge) {
      // One charge row per visit: bring back a removed one rather than insert.
      const row = existing
        ? await tx.visitCharge.update({
            where: { id: existing.id },
            data: { amount: charge, deletedAt: null, createdById: user.id, createdAt: new Date() },
          })
        : await tx.visitCharge.create({
            data: { visitId, patientId: visit.patientId, amount: charge, createdById: user.id },
          });
      chargeId = row.id;
    }
    let paymentId: string | undefined;
    if (paid && method) {
      const row = await tx.payment.create({
        data: { visitId, patientId: visit.patientId, amount: paid, method, createdById: user.id },
      });
      paymentId = row.id;
    }
    ids.chargeId = chargeId;
    ids.paymentId = paymentId;
    return `/visits/${visitId}`;
  });
  const result = once.replay ? {} : ids;

  if (result.chargeId) {
    await logAudit(user.id, "visitCharge", result.chargeId, "CREATE", { visitId, amount: charge!.toString() });
  }
  if (result.paymentId) {
    await logAudit(user.id, "payment", result.paymentId, "CREATE", {
      visitId,
      amount: paid!.toString(),
      method,
    });
  }
  redirect(once.path);
}

/** A payment not tied to a session: an advance, or paying off a balance. */
export async function recordPaymentAction(patientId: string, _prev: State, formData: FormData): Promise<State> {
  const user = await requirePermission("payments.record");
  const patient = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!patient || patient.deletedAt) return { error: "Patient not found." };

  const amount = parseAmount(formData.get("amount"));
  if (!amount || amount.isZero()) return { error: "Enter the amount received, like 2000." };
  const method = parseMethod(formData.get("method"));
  if (!method) return { error: "Choose Cash or Bank transfer." };
  const notes = text(formData.get("notes"));

  let paymentId: string | undefined;
  const once = await runOnce(formData, user.id, async (tx) => {
    const payment = await tx.payment.create({
      data: { patientId, amount, method, notes, createdById: user.id },
    });
    paymentId = payment.id;
    return `/patients/${patientId}#payments`;
  });
  if (!once.replay && paymentId) {
    await logAudit(user.id, "payment", paymentId, "CREATE", { amount: amount.toString(), method, notes });
  }
  redirect(once.path);
}

/** Change a session charge's amount (rules in editBlocker). */
export async function updateChargeAction(chargeId: string, _prev: State, formData: FormData): Promise<State> {
  const user = await requirePermission("payments.record");
  const row = await prisma.visitCharge.findUnique({ where: { id: chargeId } });
  if (!row) return { error: "Entry not found." };
  const blocked = editBlocker(user, row);
  if (blocked) return { error: blocked };

  const amount = parseAmount(formData.get("amount"));
  if (!amount) return { error: "Enter an amount like 800 or 750.50." };
  const reason = text(formData.get("reason"));
  if (needsReason(user, row) && !reason) return { error: "Give a short reason for the correction." };

  await prisma.visitCharge.update({ where: { id: chargeId }, data: { amount } });
  await logAudit(user.id, "visitCharge", chargeId, "UPDATE", {
    before: row.amount.toString(),
    after: amount.toString(),
    reason,
  });
  redirect(safeReturn(formData.get("returnTo"), `/visits/${row.visitId}`));
}

/** Change a payment's amount / method / note (rules in editBlocker). */
export async function updatePaymentAction(paymentId: string, _prev: State, formData: FormData): Promise<State> {
  const user = await requirePermission("payments.record");
  const row = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!row) return { error: "Entry not found." };
  const blocked = editBlocker(user, row);
  if (blocked) return { error: blocked };

  const amount = parseAmount(formData.get("amount"));
  if (!amount || amount.isZero()) return { error: "Enter an amount like 500 or 450.50." };
  const method = parseMethod(formData.get("method"));
  if (!method) return { error: "Choose Cash or Bank transfer." };
  const notes = text(formData.get("notes"));
  const reason = text(formData.get("reason"));
  if (needsReason(user, row) && !reason) return { error: "Give a short reason for the correction." };

  await prisma.payment.update({ where: { id: paymentId }, data: { amount, method, notes: notes ?? null } });
  await logAudit(user.id, "payment", paymentId, "UPDATE", {
    before: { amount: row.amount.toString(), method: row.method, notes: row.notes },
    after: { amount: amount.toString(), method, notes },
    reason,
  });
  redirect(safeReturn(formData.get("returnTo"), `/patients/${row.patientId}#payments`));
}

/** Remove an entry entered by mistake. Kept in the database, hidden from totals. */
export async function removeEntryAction(
  kind: "charge" | "payment",
  id: string,
  _prev: State,
  formData: FormData
): Promise<State> {
  const user = await requirePermission("payments.record");
  const row =
    kind === "charge"
      ? await prisma.visitCharge.findUnique({ where: { id } })
      : await prisma.payment.findUnique({ where: { id } });
  if (!row) return { error: "Entry not found." };
  const blocked = editBlocker(user, row);
  if (blocked) return { error: blocked };
  const reason = text(formData.get("reason"));
  if (needsReason(user, row) && !reason) return { error: "Give a short reason for removing it." };

  if (kind === "charge") {
    await prisma.visitCharge.update({ where: { id }, data: { deletedAt: new Date() } });
  } else {
    await prisma.payment.update({ where: { id }, data: { deletedAt: new Date() } });
  }
  await logAudit(user.id, kind === "charge" ? "visitCharge" : "payment", id, "DELETE", {
    amount: row.amount.toString(),
    reason,
  });
  redirect(safeReturn(formData.get("returnTo"), `/patients/${row.patientId}#payments`));
}
