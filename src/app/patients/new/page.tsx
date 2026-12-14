import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { PatientForm } from "@/components/patient-form";
import { createPatientAction } from "../actions";

export default async function NewPatientPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "patients.create")) redirect("/patients");

  const physios = await prisma.user.findMany({ where: { role: "PHYSIO", active: true } });

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Register patient</h1>
      <PatientForm action={createPatientAction} physios={physios} submitLabel="Register patient" />
    </AppShell>
  );
}
