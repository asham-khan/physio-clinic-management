"use client";

import { useActionState } from "react";
import { approveThisDeviceAction } from "@/app/staff/actions";

export function ApproveDeviceForm() {
  const [state, formAction, pending] = useActionState(approveThisDeviceAction, {});
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <label htmlFor="deviceName" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Name for this device
        </label>
        <input
          id="deviceName"
          name="name"
          required
          maxLength={60}
          placeholder="e.g. Clinic laptop"
          className="w-56 rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-base font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Approving…" : "Approve this device"}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}
    </form>
  );
}
