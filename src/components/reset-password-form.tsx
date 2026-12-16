"use client";

import { useActionState } from "react";

type Action = (
  prevState: { error?: string; ok?: boolean } | undefined,
  formData: FormData
) => Promise<{ error?: string; ok?: boolean }>;

const inputClass =
  "w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";

/** Collapsible "Reset password" form for one row of the staff list. */
export function ResetPasswordForm({ action, name }: { action: Action; name: string }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50">
        Reset password
      </summary>
      {state?.ok ? (
        <p role="status" className="mt-2 text-green-700 dark:text-green-400">
          Password changed. {name} has been signed out everywhere and must log in with the new password.
        </p>
      ) : (
        <form action={formAction} className="mt-2 w-56 space-y-2">
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            placeholder="New password"
            aria-label={`New password for ${name}`}
            className={inputClass}
          />
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            placeholder="Repeat new password"
            aria-label="Repeat new password"
            className={inputClass}
          />
          {state?.error && (
            <p role="alert" className="text-red-600 dark:text-red-400">
              {state.error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {pending ? "Saving…" : "Set password"}
          </button>
        </form>
      )}
    </details>
  );
}
