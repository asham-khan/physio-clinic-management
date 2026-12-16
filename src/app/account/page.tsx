import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { ChangePasswordForm } from "@/components/change-password-form";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">My account</h1>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:max-w-md">
        <div>
          <dt className="font-medium text-zinc-500">Name</dt>
          <dd className="text-zinc-900 dark:text-zinc-50">{user.name}</dd>
        </div>
        <div>
          <dt className="font-medium text-zinc-500">Username</dt>
          <dd className="text-zinc-900 dark:text-zinc-50">{user.username}</dd>
        </div>
        <div>
          <dt className="font-medium text-zinc-500">Role</dt>
          <dd className="text-zinc-900 dark:text-zinc-50">{user.role}</dd>
        </div>
      </dl>
      <h2 className="mt-8 text-sm font-semibold text-zinc-700 dark:text-zinc-300">Change password</h2>
      <ChangePasswordForm />
    </AppShell>
  );
}
