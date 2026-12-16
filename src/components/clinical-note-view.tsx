import type { ClinicalNote } from "@prisma/client";
import { asExercises, formatExercise, modalitiesLabel } from "@/lib/clinical-notes";

/** Server-rendered, read-only display of one clinical note. */
export function ClinicalNoteView({ note }: { note: ClinicalNote }) {
  const exercises = asExercises(note.exercises);
  const modalities = modalitiesLabel(note.modalities);
  const pain =
    note.painScoreBefore != null || note.painScoreAfter != null
      ? `${note.painScoreBefore ?? "—"} → ${note.painScoreAfter ?? "—"}`
      : null;

  return (
    <dl className="grid grid-cols-1 gap-3 text-sm">
      <Field label="Pain (before → after)" value={pain} />
      <Field label="Assessment" value={note.assessmentText} />
      <Field label="Treatment given" value={note.treatmentText} />
      <Field label="Modalities" value={modalities || null} />
      <div>
        <dt className="font-medium text-zinc-500">Exercises</dt>
        <dd className="text-zinc-900 dark:text-zinc-50">
          {exercises.length === 0 ? (
            "—"
          ) : (
            <ul className="list-disc pl-5">
              {exercises.map((ex, i) => (
                <li key={i}>{formatExercise(ex)}</li>
              ))}
            </ul>
          )}
        </dd>
      </div>
      <Field label="Patient response" value={note.patientResponseText} />
      <Field label="Progress notes" value={note.progressNotes} />
      <Field label="Home exercise plan" value={note.homeExercisePlanText} />
      <Field label="Plan for next session" value={note.nextSessionPlanText} />
    </dl>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="font-medium text-zinc-500">{label}</dt>
      <dd className="whitespace-pre-wrap text-zinc-900 dark:text-zinc-50">{value ?? "—"}</dd>
    </div>
  );
}
