import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        Welcome, {user.name}
      </h1>
      <div className="mt-4 rounded-xl border border-dashed border-zinc-300 p-8 text-sm text-zinc-500 dark:border-zinc-700">
        Visits, clinical notes, and billing modules land in upcoming build
        phases. Patients and staff management are live.
      </div>
    </AppShell>
  );
}
