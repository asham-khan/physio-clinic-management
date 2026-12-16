import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission, CLINICIAN_ROLES, isClinician } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { ScheduleVisitForm } from "@/components/schedule-visit-form";
import { newSubmissionKey } from "@/lib/submission";

export default async function NewVisitPage({
  searchParams,
}: {
  searchParams: Promise<{ patientId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "visits.manage")) redirect("/visits");

  const { patientId } = await searchParams;

  const [patients, physios] = await Promise.all([
    prisma.patient.findMany({ where: { deletedAt: null }, orderBy: { fullName: "asc" } }),
    prisma.user.findMany({ where: { role: { in: [...CLINICIAN_ROLES] }, active: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Schedule visit</h1>
      <ScheduleVisitForm
        patients={patients}
        physios={physios}
        defaultPatientId={patientId}
        defaultPhysioId={isClinician(user.role) ? user.id : undefined}
        submissionKey={newSubmissionKey()}
      />
    </AppShell>
  );
}
