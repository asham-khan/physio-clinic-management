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
        <div className={`${COLUMN} flex items-center justify-between gap-3 pt-3 sm:pb-3`}>
          <Link href="/dashboard" className="truncate font-semibold text-zinc-900 dark:text-zinc-50">
            {CLINIC_NAME}
          </Link>
          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/account"
              className="hidden text-sm text-zinc-500 hover:text-zinc-900 sm:inline dark:hover:text-zinc-50"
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
        {/* One row; on phones it scrolls sideways instead of wrapping onto extra lines. */}
        <nav
          className={`${COLUMN} -mb-px flex gap-1 overflow-x-auto whitespace-nowrap pb-0 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]`}
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-2 py-2.5 text-sm font-medium text-zinc-600 first:pl-0 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/account"
            className="px-2 py-2.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 sm:hidden dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            My account
          </Link>
        </nav>
      </header>
      <main className={`${COLUMN} flex flex-1 flex-col py-6`}>{children}</main>
    </div>
  );
}
