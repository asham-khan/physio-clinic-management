import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentDevice, getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { StaffActiveToggle } from "@/components/staff-active-toggle";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { resetStaffPasswordAction, revokeDeviceAction } from "./actions";
import { ApproveDeviceForm } from "@/components/approve-device-form";

export default async function StaffPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "staff.manage")) redirect("/dashboard");

  const [staff, devices, thisDevice] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.trustedDevice.findMany({
      where: { revokedAt: null },
      orderBy: { createdAt: "asc" },
      include: { approvedBy: true },
    }),
    getCurrentDevice(),
  ]);
  const fmt = (d: Date) =>
    d.toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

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

      <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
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
      <section id="devices" className="mt-10 scroll-mt-6">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Approved devices</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Physio, receptionist and assistant accounts can only sign in on these devices. The owner and admins can
          sign in anywhere.
        </p>

        <div className="mt-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          {thisDevice ? (
            <p className="text-sm text-green-700 dark:text-green-400">
              This device is approved as <strong>{thisDevice.name}</strong>.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
                This device is <strong>not</strong> approved. Only approve the clinic&apos;s own computer — staff
                will be able to sign in on it.
              </p>
              <ApproveDeviceForm />
            </>
          )}
        </div>

        {devices.length > 0 ? (
          <ul className="mt-4 divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
            {devices.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block font-medium text-zinc-900 dark:text-zinc-50">
                    {d.name}
                    {thisDevice?.id === d.id && <span className="ml-2 text-xs font-normal text-zinc-500">(this device)</span>}
                  </span>
                  <span className="block text-xs text-zinc-500">
                    Approved by {d.approvedBy.name}, {fmt(d.createdAt)} ·{" "}
                    {d.lastUsedAt ? `last staff sign-in ${fmt(d.lastUsedAt)}` : "no staff sign-ins yet"}
                  </span>
                </span>
                <form action={revokeDeviceAction.bind(null, d.id)}>
                  <button
                    type="submit"
                    className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    Revoke
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">
            No devices approved yet, so physios can&apos;t sign in anywhere. Sign in on the clinic computer and approve it
            here.
          </p>
        )}
      </section>
    </AppShell>
  );
}
