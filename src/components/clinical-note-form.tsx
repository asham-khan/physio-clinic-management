"use client";

import { useActionState } from "react";
import { SubmissionKeyInput } from "@/components/submission-key-input";

type Action = (
  prevState: { error?: string } | undefined,
  formData: FormData
) => Promise<{ error?: string }>;

export type ClinicalNoteDefaults = {
  painScoreBefore?: number | null;
  painScoreAfter?: number | null;
  assessmentText?: string | null;
  treatmentText?: string | null;
  modalitiesSelected?: string[];
  modalitiesOther?: string;
  exercisesText?: string;
  patientResponseText?: string | null;
  progressNotes?: string | null;
  homeExercisePlanText?: string | null;
  nextSessionPlanText?: string | null;
};

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";
const labelClass = "text-sm font-medium text-zinc-700 dark:text-zinc-300";

export function ClinicalNoteForm({
  action,
  modalityOptions,
  defaults,
  isRevision,
  submissionKey,
}: {
  action: Action;
  modalityOptions: readonly string[];
  defaults: ClinicalNoteDefaults;
  isRevision: boolean;
  submissionKey: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const selected = new Set(defaults.modalitiesSelected ?? []);

  return (
    <form action={formAction} className="space-y-5">
      <SubmissionKeyInput value={submissionKey} />
      <div className="grid grid-cols-2 gap-4">
        <PainField name="painScoreBefore" label="Pain before (0–10)" value={defaults.painScoreBefore} />
        <PainField name="painScoreAfter" label="Pain after (0–10)" value={defaults.painScoreAfter} />
      </div>

      <TextArea name="assessmentText" label="Assessment" rows={3} value={defaults.assessmentText} />
      <TextArea name="treatmentText" label="Treatment given" rows={3} value={defaults.treatmentText} />

      <fieldset className="space-y-2">
        <legend className={labelClass}>Modalities</legend>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {modalityOptions.map((m) => (
            <label key={m} className="flex items-center gap-2 py-1 text-sm text-zinc-800 dark:text-zinc-200">
              <input
                type="checkbox"
                name="modalities"
                value={m}
                defaultChecked={selected.has(m)}
                className="h-5 w-5 shrink-0"
              />
              {m}
            </label>
          ))}
        </div>
        <input
          name="modalitiesOther"
          aria-label="Other modalities"
          placeholder="Other (optional)"
          defaultValue={defaults.modalitiesOther ?? ""}
          className={inputClass}
        />
      </fieldset>

      <div className="space-y-1">
        <label htmlFor="exercisesText" className={labelClass}>
          Exercises
        </label>
        <p className="text-xs text-zinc-500">One per line. Add sets×reps at the end, e.g. “Quad sets 3x10”.</p>
        <textarea
          id="exercisesText"
          name="exercisesText"
          rows={4}
          defaultValue={defaults.exercisesText ?? ""}
          className={inputClass}
        />
      </div>

      <TextArea name="patientResponseText" label="Patient response" rows={2} value={defaults.patientResponseText} />
      <TextArea name="progressNotes" label="Progress notes" rows={2} value={defaults.progressNotes} />
      <TextArea name="homeExercisePlanText" label="Home exercise plan" rows={3} value={defaults.homeExercisePlanText} />
      <TextArea name="nextSessionPlanText" label="Plan for next session" rows={2} value={defaults.nextSessionPlanText} />

      {isRevision && (
        <div className="space-y-1">
          <label htmlFor="revisionReason" className={labelClass}>
            Reason for revision <span className="text-red-600">*</span>
          </label>
          <input id="revisionReason" name="revisionReason" required className={inputClass} />
          <p className="text-xs text-zinc-500">The original note is kept; this creates a new revision.</p>
        </div>
      )}

      {state?.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-base font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Saving…" : isRevision ? "Save revision" : "Save note"}
      </button>
    </form>
  );
}

function PainField({ name, label, value }: { name: string; label: string; value?: number | null }) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="number"
        inputMode="numeric"
        min={0}
        max={10}
        step={1}
        defaultValue={value ?? ""}
        className={inputClass}
      />
    </div>
  );
}

function TextArea({
  name,
  label,
  rows,
  value,
}: {
  name: string;
  label: string;
  rows: number;
  value?: string | null;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <textarea id={name} name={name} rows={rows} defaultValue={value ?? ""} className={inputClass} />
    </div>
  );
}
