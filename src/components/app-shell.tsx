import Link from "next/link";
import type { User } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { logoutAction } from "@/app/actions/logout";
import { CLINIC_NAME } from "@/lib/clinic";

// Header and page content share one centred column so every screen lines up.
const COLUMN = "mx-auto w-full max-w-4xl px-4 sm:px-6";

export function AppShell({ user, children }: { user: User; children: React.ReactNode }) {
  const navItems = [
    { href: "/dashboard", label: "Dashboard", show: true },
    { href: "/patients", label: "Patients", show: hasPermission(user.role, "patients.view") },
    { href: "/visits", label: "Visits", show: hasPermission(user.role, "visits.view") },
    { href: "/reports", label: "Reports", show: hasPermission(user.role, "reports.ownPatients") },
    { href: "/staff", label: "Staff", show: hasPermission(user.role, "staff.manage") },
  ].filter((item) => item.show);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-zinc-200 dark:border-zinc-800">
        <div className={`${COLUMN} flex flex-wrap items-center justify-between gap-3 py-3`}>
          <nav className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-zinc-900 dark:text-zinc-50">{CLINIC_NAME}</span>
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
            <Link
              href="/account"
              className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-50"
            >
              {user.name} · {user.role}
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className={`${COLUMN} flex flex-1 flex-col py-6`}>{children}</main>
    </div>
  );
}
