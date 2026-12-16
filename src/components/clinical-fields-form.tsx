"use client";

import { useActionState } from "react";
import type { Patient } from "@prisma/client";
import { ClinicalIntakeFields } from "@/components/patient-form";

type Action = (
  prevState: { error?: string } | undefined,
  formData: FormData
) => Promise<{ error?: string }>;

/** Physio's restricted edit form: clinical intake fields only. */
export function ClinicalFieldsForm({ action, patient }: { action: Action; patient: Patient }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="mt-4 grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
      <ClinicalIntakeFields patient={patient} />
      {state?.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400 sm:col-span-2">
          {state.error}
        </p>
      )}
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-base font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "Saving…" : "Save clinical details"}
        </button>
      </div>
    </form>
  );
}
