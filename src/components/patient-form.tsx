"use client";

import { useActionState } from "react";
import type { Patient, User } from "@prisma/client";
import { ModalitiesPicker } from "@/components/modalities-picker";
import { SubmissionKeyInput } from "@/components/submission-key-input";

type Action = (
  prevState: { error?: string } | undefined,
  formData: FormData
) => Promise<{ error?: string }>;

export function PatientForm({
  action,
  patient,
  physios,
  submitLabel,
  defaultClinicianId,
  submissionKey,
}: {
  action: Action;
  patient?: Patient;
  physios: User[];
  submitLabel: string;
  /** Pre-selected clinician for a new patient (e.g. the physio registering them). */
  defaultClinicianId?: string;
  /** One-time key for create forms (see src/lib/submission.ts). */
  submissionKey?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <SubmissionKeyInput value={submissionKey} />
      <Field label="Full name" name="fullName" required defaultValue={patient?.fullName} />
      <Field
        label="Date of birth"
        name="dob"
        type="date"
        defaultValue={patient?.dob ? patient.dob.toISOString().slice(0, 10) : undefined}
      />
      <Field label="Gender" name="gender" defaultValue={patient?.gender ?? undefined} />
      <Field label="Phone" name="phone" defaultValue={patient?.phone ?? undefined} />
      <Field label="Address" name="address" defaultValue={patient?.address ?? undefined} className="sm:col-span-2" />
      <Field
        label="Emergency contact name"
        name="emergencyContactName"
        defaultValue={patient?.emergencyContactName ?? undefined}
      />
      <Field
        label="Emergency contact phone"
        name="emergencyContactPhone"
        defaultValue={patient?.emergencyContactPhone ?? undefined}
      />
      <Field
        label="Referring doctor"
        name="referringDoctor"
        defaultValue={patient?.referringDoctor ?? undefined}
      />
      <div className="space-y-1">
        <label htmlFor="assignedPhysioId" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Assigned clinician
        </label>
        <select
          id="assignedPhysioId"
          name="assignedPhysioId"
          defaultValue={patient ? (patient.assignedPhysioId ?? "") : (defaultClinicianId ?? "")}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="">Unassigned</option>
          {physios.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <h2 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50 sm:col-span-2">
        Clinical details
      </h2>
      <ClinicalIntakeFields patient={patient} />

      <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400 sm:col-span-2">
        <input type="checkbox" name="isTestRecord" defaultChecked={patient?.isTestRecord} />
        Mark as a test/demo record (excluded from real reports)
      </label>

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
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
  className,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  className?: string;
}) {
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <label htmlFor={name} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
      />
    </div>
  );
}

/**
 * Clinical intake section, shared by the full registration form and the
 * physio's clinical-only edit form. Expects a 2-column grid parent.
 */
export function ClinicalIntakeFields({ patient }: { patient?: Patient }) {
  return (
    <>
      <TextArea
        label="Present complaint"
        name="presentComplaint"
        defaultValue={patient?.presentComplaint ?? undefined}
        className="sm:col-span-2"
      />
      <TextArea
        label="Medical history"
        name="medicalHistorySummary"
        defaultValue={patient?.medicalHistorySummary ?? undefined}
        className="sm:col-span-2"
      />
      <TextArea
        label="Assessment"
        name="assessment"
        defaultValue={patient?.assessment ?? undefined}
        className="sm:col-span-2"
      />
      <TextArea
        label="Investigation"
        name="investigation"
        defaultValue={patient?.investigation ?? undefined}
      />
      <TextArea label="Diagnosis" name="diagnosis" defaultValue={patient?.diagnosis ?? undefined} />
      <fieldset className="space-y-4 border-l-2 border-zinc-200 pl-4 dark:border-zinc-700 sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">Treatment plan</legend>
        <ModalitiesPicker name="modalities" label="Modalities" defaultValue={patient?.modalities} />
        <TextArea
          label="Exercises"
          name="exercises"
          placeholder="One per line, e.g. Bridges 3x12"
          defaultValue={patient?.exercises ?? undefined}
        />
      </fieldset>
      <TextArea
        label="Suggestions (things to avoid)"
        name="suggestions"
        placeholder="e.g. Avoid stairs, no heavy lifting, don't sit for long periods"
        defaultValue={patient?.suggestions ?? undefined}
        className="sm:col-span-2"
      />
    </>
  );
}

function TextArea({
  label,
  name,
  defaultValue,
  placeholder,
  className,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <label htmlFor={name} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        rows={3}
        className="w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
      />
    </div>
  );
}
