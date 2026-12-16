import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { ClinicalNoteView } from "@/components/clinical-note-view";
import { VisitActions } from "@/components/visit-actions";
import { canViewNotesForVisit, getNoteHistory, noteWriteBlocker } from "@/lib/clinical-notes";

export default async function VisitDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "visits.view")) redirect("/dashboard");

  const { id } = await params;
  const visit = await prisma.visit.findUnique({
    where: { id },
    include: { patient: true, physio: true },
  });
  if (!visit || visit.deletedAt) notFound();

  const canViewNotes = canViewNotesForVisit(user, visit);
  const history = canViewNotes ? await getNoteHistory(visit.id) : [];
  const head = history.find((n) => !history.some((other) => other.supersedesId === n.id)) ?? null;
  const canWrite = noteWriteBlocker(user, visit) === null;
  const ownsOrNotPhysio = user.role !== "PHYSIO" || visit.physioId === user.id;
  const canCheckInOut = hasPermission(user.role, "visits.checkInOut") && ownsOrNotPhysio;
  const canManage = hasPermission(user.role, "visits.manage") && ownsOrNotPhysio;

  return (
    <AppShell user={user}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
            <Link href={`/patients/${visit.patientId}`}>{visit.patient.fullName}</Link>{" "}
            <span className="text-base font-normal text-zinc-500">
              {visit.patient.patientNumber} · Visit #{visit.visitNumber}
            </span>
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {visit.scheduledAt.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} ·{" "}
            {visit.physio?.name ?? "No clinician assigned"} · {visit.status.replace("_", " ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <VisitActions
            visitId={visit.id}
            status={visit.status}
            canCheckInOut={canCheckInOut}
            canManage={canManage}
            hideWhenEmpty
          />
          {canViewNotes && canWrite && (
            <Link
              href={`/visits/${visit.id}/note`}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {head ? "Revise note" : "Write note"}
            </Link>
          )}
        </div>
      </div>

      {canViewNotes && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Clinical note</h2>
          {head ? (
            <div className="mt-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="mb-3 text-xs text-zinc-500">
                By {head.author.name} · {head.createdAt.toLocaleString()}
                {history.length > 1 && ` · revision ${history.length}`}
              </p>
              <ClinicalNoteView note={head} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">
              No note yet.
              {!canWrite && visit.status === "SCHEDULED" && " A note can be written once the patient checks in."}
            </p>
          )}

          {history.length > 1 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-zinc-600 dark:text-zinc-400">
                Revision history ({history.length} versions)
              </summary>
              <ol className="mt-2 space-y-4">
                {[...history].reverse().map((note, i) => (
                  <li key={note.id} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                    <p className="mb-3 text-xs text-zinc-500">
                      Version {history.length - i} · {note.author.name} · {note.createdAt.toLocaleString()}
                      {note.revisionReason && <> · Reason: {note.revisionReason}</>}
                    </p>
                    <ClinicalNoteView note={note} />
                  </li>
                ))}
              </ol>
            </details>
          )}
        </section>
      )}
    </AppShell>
  );
}
