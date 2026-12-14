import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { AppShell } from "@/components/app-shell";
import { StaffForm } from "@/components/staff-form";

export default async function NewStaffPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "staff.manage")) redirect("/dashboard");

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Add staff account</h1>
      <StaffForm />
    </AppShell>
  );
}
