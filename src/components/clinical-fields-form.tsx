"use client";

import { useActionState } from "react";
import type { Patient } from "@prisma/client";

type Action = (
  prevState: { error?: string } | undefined,
  formData: FormData
) => Promise<{ error?: string }>;

export function ClinicalFieldsForm({ action, patient }: { action: Action; patient: Patient }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="mt-4 max-w-2xl space-y-4">
      <div className="space-y-1">
        <label htmlFor="medicalHistorySummary" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Medical history
        </label>
        <textarea
          id="medicalHistorySummary"
          name="medicalHistorySummary"
          rows={4}
          defaultValue={patient.medicalHistorySummary ?? undefined}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="knownAllergies" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Known allergies
        </label>
        <textarea
          id="knownAllergies"
          name="knownAllergies"
          rows={2}
          defaultValue={patient.knownAllergies ?? undefined}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>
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
        {pending ? "Saving…" : "Save clinical notes"}
      </button>
    </form>
  );
}
