import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { PatientForm } from "@/components/patient-form";
import { updatePatientAction, updatePatientClinicalFieldsAction } from "../actions";
import { ClinicalFieldsForm } from "@/components/clinical-fields-form";

export default async function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "patients.view")) redirect("/dashboard");

  const { id } = await params;
  const patient = await prisma.patient.findUnique({ where: { id } });
  if (!patient || patient.deletedAt) notFound();

  const canEditFull = hasPermission(user.role, "patients.edit");
  const canEditClinical =
    hasPermission(user.role, "patients.editClinicalFields") &&
    (user.role !== "PHYSIO" || patient.assignedPhysioId === user.id);

  const physios = canEditFull
    ? await prisma.user.findMany({ where: { role: "PHYSIO", active: true } })
    : [];

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        {patient.fullName}{" "}
        <span className="text-base font-normal text-zinc-500">{patient.patientNumber}</span>
      </h1>

      {canEditFull && (
        <PatientForm
          action={updatePatientAction.bind(null, patient.id)}
          patient={patient}
          physios={physios}
          submitLabel="Save changes"
        />
      )}

      {!canEditFull && canEditClinical && (
        <ClinicalFieldsForm
          action={updatePatientClinicalFieldsAction.bind(null, patient.id)}
          patient={patient}
        />
      )}

      {!canEditFull && !canEditClinical && (
        <dl className="mt-4 grid max-w-2xl grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <ReadOnlyField label="Phone" value={patient.phone} />
          <ReadOnlyField label="Gender" value={patient.gender} />
          <ReadOnlyField label="Emergency contact" value={patient.emergencyContactName} />
          <ReadOnlyField label="Emergency phone" value={patient.emergencyContactPhone} />
          <ReadOnlyField
            label="Medical history"
            value={patient.medicalHistorySummary}
            className="sm:col-span-2"
          />
        </dl>
      )}
    </AppShell>
  );
}

function ReadOnlyField({
  label,
  value,
  className,
}: {
  label: string;
  value: string | null;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="font-medium text-zinc-500">{label}</dt>
      <dd className="text-zinc-900 dark:text-zinc-50">{value ?? "—"}</dd>
    </div>
  );
}
