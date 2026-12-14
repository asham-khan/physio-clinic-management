import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { VisitActions } from "@/components/visit-actions";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export default async function VisitsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "visits.view")) redirect("/dashboard");

  const { date } = await searchParams;
  const selectedDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayISO();

  const dayStart = new Date(`${selectedDate}T00:00:00`);
  const dayEnd = new Date(`${selectedDate}T23:59:59.999`);

  const visits = await prisma.visit.findMany({
    where: {
      deletedAt: null,
      scheduledAt: { gte: dayStart, lte: dayEnd },
      ...(user.role === "PHYSIO" ? { physioId: user.id } : {}),
    },
    orderBy: { scheduledAt: "asc" },
    include: { patient: true, physio: true },
  });

  const canCheckInOut = hasPermission(user.role, "visits.checkInOut");
  const canManage = hasPermission(user.role, "visits.manage");

  return (
    <AppShell user={user}>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
          Visits — {selectedDate === todayISO() ? "Today" : selectedDate}
        </h1>
        {canManage && (
          <Link
            href="/visits/new"
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Schedule visit
          </Link>
        )}
      </div>

      <form className="mt-4 flex items-center gap-2" action="/visits">
        <input
          type="date"
          name="date"
          defaultValue={selectedDate}
          className="rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          Go
        </button>
        <Link href="/visits" className="text-sm text-zinc-500 underline">
          Today
        </Link>
      </form>

      <div className="mt-4 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-2">Time</th>
              <th className="px-4 py-2">Patient</th>
              <th className="px-4 py-2">Visit #</th>
              <th className="px-4 py-2">Physio</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((visit) => (
              <tr key={visit.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-4 py-2">
                  {visit.scheduledAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-4 py-2">
                  <Link href={`/patients/${visit.patientId}`} className="font-medium text-zinc-900 dark:text-zinc-50">
                    {visit.patient.fullName}
                  </Link>{" "}
                  <span className="text-zinc-500">{visit.patient.patientNumber}</span>
                </td>
                <td className="px-4 py-2">#{visit.visitNumber}</td>
                <td className="px-4 py-2">{visit.physio?.name ?? "—"}</td>
                <td className="px-4 py-2">
                  <StatusBadge status={visit.status} />
                </td>
                <td className="px-4 py-2">
                  <VisitActions
                    visitId={visit.id}
                    status={visit.status}
                    canCheckInOut={canCheckInOut}
                    canManage={canManage}
                  />
                </td>
              </tr>
            ))}
            {visits.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                  No visits scheduled for this date.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

const STATUS_STYLES: Record<string, string> = {
  SCHEDULED: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  CHECKED_IN: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200",
  IN_PROGRESS: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200",
  COMPLETED: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200",
  NO_SHOW: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
  CANCELLED: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status] ?? ""}`}>
      {status.replace("_", " ")}
    </span>
  );
}
