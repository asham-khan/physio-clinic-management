import Link from "next/link";
import type { User } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { logoutAction } from "@/app/actions/logout";

export function AppShell({ user, children }: { user: User; children: React.ReactNode }) {
  const navItems = [
    { href: "/dashboard", label: "Dashboard", show: true },
    { href: "/patients", label: "Patients", show: hasPermission(user.role, "patients.view") },
    { href: "/visits", label: "Visits", show: hasPermission(user.role, "visits.view") },
    { href: "/staff", label: "Staff", show: hasPermission(user.role, "staff.manage") },
  ].filter((item) => item.show);

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <nav className="flex items-center gap-4">
          <span className="font-semibold text-zinc-900 dark:text-zinc-50">Clinic</span>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <span className="text-sm text-zinc-500">
            {user.name} · {user.role}
          </span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="flex flex-1 flex-col p-6">{children}</main>
    </div>
  );
}
