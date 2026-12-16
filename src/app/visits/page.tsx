import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission, isClinician } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { VisitActions } from "@/components/visit-actions";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export default async function VisitsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; show?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "visits.view")) redirect("/dashboard");

  const { date, show } = await searchParams;
  // Clinicians can flip between their own list and everyone's. Physios default
  // to their own; the Owner (who also oversees the clinic) defaults to all.
  const clinician = isClinician(user.role);
  const onlyMine = clinician && (show ? show === "mine" : user.role === "PHYSIO");
  const selectedDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayISO();

  const dayStart = new Date(`${selectedDate}T00:00:00`);
  const dayEnd = new Date(`${selectedDate}T23:59:59.999`);

  const visits = await prisma.visit.findMany({
    where: {
      deletedAt: null,
      scheduledAt: { gte: dayStart, lte: dayEnd },
      ...(onlyMine ? { physioId: user.id } : {}),
    },
    orderBy: { scheduledAt: "asc" },
    include: { patient: true, physio: true },
  });

  const canSeeNotes = hasPermission(user.role, "clinicalNotes.view");
  const notedVisitIds = canSeeNotes
    ? new Set(
        (
          await prisma.clinicalNote.findMany({
            where: { visitId: { in: visits.map((v) => v.id) }, supersededBy: null },
            select: { visitId: true },
          })
        ).map((n) => n.visitId)
      )
    : new Set<string>();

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

      <form className="mt-4 flex flex-wrap items-center gap-2" action="/visits">
        {clinician && <input type="hidden" name="show" value={onlyMine ? "mine" : "all"} />}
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
        <Link href={clinician ? `/visits?show=${onlyMine ? "mine" : "all"}` : "/visits"} className="text-sm text-zinc-500 underline">
          Today
        </Link>
        {clinician && (
          <span className="ml-auto flex overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700">
            {(["mine", "all"] as const).map((opt) => {
              const active = (opt === "mine") === onlyMine;
              return (
                <Link
                  key={opt}
                  href={`/visits?date=${selectedDate}&show=${opt}`}
                  aria-current={active ? "page" : undefined}
                  className={`px-3 py-1.5 ${active ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"}`}
                >
                  {opt === "mine" ? "My visits" : "All clinicians"}
                </Link>
              );
            })}
          </span>
        )}
      </form>

      {/* Phones: one card per visit so every button stays visible. */}
      <ul className="mt-4 space-y-3 sm:hidden">
        {visits.map((visit) => {
          const mine = user.role !== "PHYSIO" || visit.physioId === user.id;
          return (
            <li key={visit.id} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/visits/${visit.id}`} className="block font-medium text-zinc-900 dark:text-zinc-50">
                    {visit.patient.fullName}
                  </Link>
                  <p className="text-sm text-zinc-500">
                    {visit.scheduledAt.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" })} · Visit #
                    {visit.visitNumber} · {visit.physio?.name ?? "No clinician"}
                  </p>
                </div>
                <StatusBadge status={visit.status} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                {canSeeNotes ? (
                  <NoteIndicator visitId={visit.id} status={visit.status} hasNote={notedVisitIds.has(visit.id)} />
                ) : (
                  <span />
                )}
                <VisitActions
                  visitId={visit.id}
                  status={visit.status}
                  canCheckInOut={canCheckInOut && mine}
                  canManage={canManage && mine}
                  hideWhenEmpty
                />
              </div>
            </li>
          );
        })}
        {visits.length === 0 && (
          <li className="rounded-lg border border-zinc-200 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800">
            No visits scheduled for this date.
          </li>
        )}
      </ul>

      <div className="mt-4 hidden overflow-x-auto rounded-lg border border-zinc-200 sm:block dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-2">Time</th>
              <th className="px-4 py-2">Patient</th>
              <th className="px-4 py-2">Visit #</th>
              <th className="px-4 py-2">Clinician</th>
              <th className="px-4 py-2">Status</th>
              {canSeeNotes && <th className="px-4 py-2">Note</th>}
              <th className="px-4 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((visit) => (
              <tr key={visit.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-4 py-2">
                  {visit.scheduledAt.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-4 py-2">
                  <Link href={`/patients/${visit.patientId}`} className="font-medium text-zinc-900 dark:text-zinc-50">
                    {visit.patient.fullName}
                  </Link>{" "}
                  <span className="text-zinc-500">{visit.patient.patientNumber}</span>
                </td>
                <td className="px-4 py-2">
                  <Link href={`/visits/${visit.id}`} className="underline">
                    #{visit.visitNumber}
                  </Link>
                </td>
                <td className="px-4 py-2">{visit.physio?.name ?? "—"}</td>
                <td className="px-4 py-2">
                  <StatusBadge status={visit.status} />
                </td>
                {canSeeNotes && (
                  <td className="px-4 py-2">
                    <NoteIndicator visitId={visit.id} status={visit.status} hasNote={notedVisitIds.has(visit.id)} />
                  </td>
                )}
                <td className="px-4 py-2">
                  <VisitActions
                    visitId={visit.id}
                    status={visit.status}
                    canCheckInOut={canCheckInOut && (user.role !== "PHYSIO" || visit.physioId === user.id)}
                    canManage={canManage && (user.role !== "PHYSIO" || visit.physioId === user.id)}
                  />
                </td>
              </tr>
            ))}
            {visits.length === 0 && (
              <tr>
                <td colSpan={canSeeNotes ? 7 : 6} className="px-4 py-8 text-center text-zinc-500">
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
    <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status] ?? ""}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function NoteIndicator({ visitId, status, hasNote }: { visitId: string; status: string; hasNote: boolean }) {
  if (hasNote) {
    return (
      <Link href={`/visits/${visitId}`} className="text-xs font-medium text-green-700 dark:text-green-400">
        Note ✓
      </Link>
    );
  }
  if (status === "CHECKED_IN" || status === "IN_PROGRESS" || status === "COMPLETED") {
    return (
      <Link href={`/visits/${visitId}`} className="text-xs font-medium text-amber-700 dark:text-amber-400">
        Note needed
      </Link>
    );
  }
  return <span className="text-xs text-zinc-400">—</span>;
}
