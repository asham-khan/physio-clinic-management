import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { ClinicalNoteForm, type ClinicalNoteDefaults } from "@/components/clinical-note-form";
import { ClinicalNoteView } from "@/components/clinical-note-view";
import {
  MODALITIES,
  asModalities,
  formatExercises,
  getHeadNote,
  getPreviousNoteForPatient,
  noteWriteBlocker,
} from "@/lib/clinical-notes";
import { saveClinicalNoteAction } from "./actions";
import { newSubmissionKey } from "@/lib/submission";

export default async function ClinicalNotePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "clinicalNotes.create")) redirect("/visits");

  const { id } = await params;
  const visit = await prisma.visit.findUnique({ where: { id }, include: { patient: true } });
  if (!visit || visit.deletedAt) notFound();
  if (user.role === "PHYSIO" && visit.physioId !== user.id) notFound();

  const blocker = noteWriteBlocker(user, visit);
  if (blocker) redirect(`/visits/${visit.id}`);

  const [head, previous] = await Promise.all([
    getHeadNote(visit.id),
    getPreviousNoteForPatient(visit.patientId, visit.visitNumber),
  ]);

  // Values not on the current list (e.g. from before the list changed) move to
  // the "Other" box so revising/pre-filling doesn't silently drop them.
  const splitMods = (json: Parameters<typeof asModalities>[0]) => {
    const { selected, other } = asModalities(json);
    const known = selected.filter((m) => (MODALITIES as readonly string[]).includes(m));
    const unknown = selected.filter((m) => !(MODALITIES as readonly string[]).includes(m));
    return {
      modalitiesSelected: known,
      modalitiesOther: [...unknown, ...(other ? [other] : [])].join(", ") || undefined,
    };
  };

  let defaults: ClinicalNoteDefaults = {};
  if (head) {
    // Revising: start from the current note's full content. Pick fields
    // explicitly — never pass the Prisma row (with author) to a client component.
    defaults = {
      painScoreBefore: head.painScoreBefore,
      painScoreAfter: head.painScoreAfter,
      assessmentText: head.assessmentText,
      treatmentText: head.treatmentText,
      patientResponseText: head.patientResponseText,
      progressNotes: head.progressNotes,
      homeExercisePlanText: head.homeExercisePlanText,
      nextSessionPlanText: head.nextSessionPlanText,
      ...splitMods(head.modalities),
      exercisesText: formatExercises(head.exercises),
    };
  } else if (previous) {
    // New note on a follow-up visit: carry over the treatment plan only.
    defaults = {
      ...splitMods(previous.modalities),
      exercisesText: formatExercises(previous.exercises),
      homeExercisePlanText: previous.homeExercisePlanText,
    };
  }

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        {head ? "Revise note" : "Clinical note"} — {visit.patient.fullName}{" "}
        <span className="text-base font-normal text-zinc-500">Visit #{visit.visitNumber}</span>
      </h1>
      <p className="mt-1 text-sm">
        <Link href={`/visits/${visit.id}`} className="text-zinc-500 underline">
          Back to visit
        </Link>
      </p>
      {!head && previous && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Modalities, exercises and home plan pre-filled from visit #{previous.visit.visitNumber}.
        </p>
      )}

      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ClinicalNoteForm
          action={saveClinicalNoteAction.bind(null, visit.id, head?.id ?? null)}
          modalityOptions={MODALITIES}
          defaults={defaults}
          isRevision={!!head}
          submissionKey={newSubmissionKey()}
        />
        {previous && (
          <aside className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800 lg:self-start">
            <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Previous note — visit #{previous.visit.visitNumber}
            </h2>
            <p className="mb-3 text-xs text-zinc-500">
              {previous.visit.scheduledAt.toLocaleDateString("en-PK")} · {previous.author.name}
            </p>
            <ClinicalNoteView note={previous} />
          </aside>
        )}
      </div>
    </AppShell>
  );
}
