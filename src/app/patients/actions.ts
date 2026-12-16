"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { nextPatientNumber } from "@/lib/patient-number";
import { mergeModalities } from "@/lib/modalities";

const patientSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required"),
  dob: z.string().optional(),
  gender: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  referringDoctor: z.string().optional(),
  assignedPhysioId: z.string().optional(),
  isTestRecord: z.coerce.boolean().optional(),
});

const clinicalFieldsSchema = z.object({
  presentComplaint: z.string().max(5000).optional(),
  medicalHistorySummary: z.string().max(5000).optional(),
  assessment: z.string().max(5000).optional(),
  investigation: z.string().max(5000).optional(),
  diagnosis: z.string().max(5000).optional(),
  treatmentPlan: z.string().max(5000).optional(),
  exercises: z.string().max(5000).optional(),
  modalities: z.array(z.string().trim().min(1).max(100)).max(30),
});

/** Clinical intake fields shared by the full and physio-only edit forms. Empty -> null. */
function parseClinicalFields(formData: FormData) {
  const parsed = clinicalFieldsSchema.parse({
    presentComplaint: emptyToUndefined(formData.get("presentComplaint")),
    medicalHistorySummary: emptyToUndefined(formData.get("medicalHistorySummary")),
    assessment: emptyToUndefined(formData.get("assessment")),
    investigation: emptyToUndefined(formData.get("investigation")),
    diagnosis: emptyToUndefined(formData.get("diagnosis")),
    treatmentPlan: emptyToUndefined(formData.get("treatmentPlan")),
    exercises: emptyToUndefined(formData.get("exercises")),
    modalities: mergeModalities(
      formData.getAll("modalities").map(String),
      emptyToUndefined(formData.get("modalitiesOther"))
    ),
  });
  return {
    presentComplaint: parsed.presentComplaint ?? null,
    medicalHistorySummary: parsed.medicalHistorySummary ?? null,
    assessment: parsed.assessment ?? null,
    investigation: parsed.investigation ?? null,
    diagnosis: parsed.diagnosis ?? null,
    treatmentPlan: parsed.treatmentPlan ?? null,
    exercises: parsed.exercises ?? null,
    modalities: parsed.modalities,
  };
}

function emptyToUndefined(value: FormDataEntryValue | null): string | undefined {
  const str = value?.toString().trim();
  return str ? str : undefined;
}

function parsePatientForm(formData: FormData) {
  return patientSchema.parse({
    fullName: formData.get("fullName"),
    dob: emptyToUndefined(formData.get("dob")),
    gender: emptyToUndefined(formData.get("gender")),
    phone: emptyToUndefined(formData.get("phone")),
    address: emptyToUndefined(formData.get("address")),
    emergencyContactName: emptyToUndefined(formData.get("emergencyContactName")),
    emergencyContactPhone: emptyToUndefined(formData.get("emergencyContactPhone")),
    referringDoctor: emptyToUndefined(formData.get("referringDoctor")),
    assignedPhysioId: emptyToUndefined(formData.get("assignedPhysioId")),
    isTestRecord: formData.get("isTestRecord") === "on",
  });
}

export async function createPatientAction(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const user = await requirePermission("patients.create");

  const parsed = parsePatientForm(formData);
  const clinical = parseClinicalFields(formData);

  const patient = await prisma.$transaction(async (tx) => {
    const patientNumber = await nextPatientNumber(tx);
    return tx.patient.create({
      data: {
        patientNumber,
        fullName: parsed.fullName,
        dob: parsed.dob ? new Date(parsed.dob) : undefined,
        gender: parsed.gender,
        phone: parsed.phone,
        address: parsed.address,
        emergencyContactName: parsed.emergencyContactName,
        emergencyContactPhone: parsed.emergencyContactPhone,
        ...clinical,
        referringDoctor: parsed.referringDoctor,
        assignedPhysioId: parsed.assignedPhysioId || undefined,
        isTestRecord: parsed.isTestRecord ?? false,
        createdById: user.id,
      },
    });
  });

  await logAudit(user.id, "patient", patient.id, "CREATE", { ...parsed, ...clinical });
  redirect(`/patients/${patient.id}`);
}

export async function updatePatientAction(
  patientId: string,
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const user = await requirePermission("patients.edit");

  const existing = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!existing || existing.deletedAt) return { error: "Patient not found." };

  const parsed = parsePatientForm(formData);
  const clinical = parseClinicalFields(formData);

  await prisma.patient.update({
    where: { id: patientId },
    data: {
      fullName: parsed.fullName,
      dob: parsed.dob ? new Date(parsed.dob) : null,
      gender: parsed.gender,
      phone: parsed.phone,
      address: parsed.address,
      emergencyContactName: parsed.emergencyContactName,
      emergencyContactPhone: parsed.emergencyContactPhone,
      ...clinical,
      referringDoctor: parsed.referringDoctor,
      assignedPhysioId: parsed.assignedPhysioId || null,
      isTestRecord: parsed.isTestRecord ?? false,
    },
  });

  await logAudit(user.id, "patient", patientId, "UPDATE", { before: existing, after: { ...parsed, ...clinical } });
  redirect(`/patients/${patientId}`);
}

/** Restricted update for the Physio role: only clinical fields, only on patients assigned to them. */
export async function updatePatientClinicalFieldsAction(
  patientId: string,
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const user = await requirePermission("patients.editClinicalFields");

  const existing = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!existing || existing.deletedAt) return { error: "Patient not found." };
  if (user.role === "PHYSIO" && existing.assignedPhysioId !== user.id) {
    return { error: "You can only edit patients assigned to you." };
  }

  const parsed = parseClinicalFields(formData);

  await prisma.patient.update({
    where: { id: patientId },
    data: parsed,
  });

  await logAudit(user.id, "patient", patientId, "UPDATE", { before: existing, after: parsed });
  redirect(`/patients/${patientId}`);
}
