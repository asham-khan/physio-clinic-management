import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { StaffActiveToggle } from "@/components/staff-active-toggle";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { resetStaffPasswordAction } from "./actions";

export default async function StaffPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "staff.manage")) redirect("/dashboard");

  const staff = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });

  return (
    <AppShell user={user}>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Staff</h1>
        <Link
          href="/staff/new"
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Add staff account
        </Link>
      </div>

      <div className="mt-4 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Username</th>
              <th className="px-4 py-2">Role</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr
                key={member.id}
                className="border-t border-zinc-200 dark:border-zinc-800"
              >
                <td className="px-4 py-2 font-medium text-zinc-900 dark:text-zinc-50">{member.name}</td>
                <td className="px-4 py-2">{member.username}</td>
                <td className="px-4 py-2">{member.role}</td>
                <td className="px-4 py-2">{member.active ? "Active" : "Inactive"}</td>
                <td className="px-4 py-2 align-top">
                  {member.id === user.id ? (
                    <Link href="/account" className="text-sm text-zinc-500 underline">
                      My account
                    </Link>
                  ) : (
                    <div className="flex flex-wrap items-start gap-4">
                      {member.role !== "OWNER" && (
                        <StaffActiveToggle userId={member.id} active={member.active} />
                      )}
                      <ResetPasswordForm
                        action={resetStaffPasswordAction.bind(null, member.id)}
                        name={member.name}
                      />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
