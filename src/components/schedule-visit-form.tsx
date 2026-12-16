"use client";

import { useActionState } from "react";
import type { Patient, User } from "@prisma/client";
import { createVisitAction } from "@/app/visits/actions";
import { SubmissionKeyInput } from "@/components/submission-key-input";

function defaultDateTimeLocal(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export function ScheduleVisitForm({
  patients,
  physios,
  defaultPatientId,
  defaultPhysioId,
  submissionKey,
}: {
  patients: Patient[];
  physios: User[];
  defaultPatientId?: string;
  defaultPhysioId?: string;
  submissionKey: string;
}) {
  const [state, formAction, pending] = useActionState(createVisitAction, {});

  return (
    <form action={formAction} className="mt-4 grid max-w-md grid-cols-1 gap-4">
      <SubmissionKeyInput value={submissionKey} />
      <div className="space-y-1">
        <label htmlFor="patientId" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Patient
        </label>
        <select
          id="patientId"
          name="patientId"
          required
          defaultValue={defaultPatientId ?? ""}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="" disabled>
            Select patient
          </option>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.patientNumber} — {p.fullName}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor="scheduledAt" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Date &amp; time
        </label>
        <input
          id="scheduledAt"
          name="scheduledAt"
          type="datetime-local"
          required
          defaultValue={defaultDateTimeLocal()}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="physioId" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Clinician
        </label>
        <select
          id="physioId"
          name="physioId"
          defaultValue={defaultPhysioId ?? ""}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="">Patient&apos;s assigned clinician</option>
          {physios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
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
        {pending ? "Scheduling…" : "Schedule visit"}
      </button>
    </form>
  );
}
