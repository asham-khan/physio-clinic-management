"use client";

import { useActionState } from "react";
import { changeOwnPasswordAction } from "@/app/account/actions";

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";
const labelClass = "text-sm font-medium text-zinc-700 dark:text-zinc-300";

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(changeOwnPasswordAction, {});

  if (state?.ok) {
    return (
      <p role="status" className="mt-2 text-sm text-green-700 dark:text-green-400">
        Password changed. You stay signed in here; any other devices have been signed out.
      </p>
    );
  }

  return (
    <form action={formAction} className="mt-2 space-y-3 sm:max-w-sm">
      <div className="space-y-1">
        <label htmlFor="current" className={labelClass}>Current password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" required className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="password" className={labelClass}>New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="confirm" className={labelClass}>Repeat new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required className={inputClass} />
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{state.error}</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-base font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
