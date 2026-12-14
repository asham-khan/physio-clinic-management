"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setStaffActiveAction } from "@/app/staff/actions";

export function StaffActiveToggle({ userId, active }: { userId: string; active: boolean }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await setStaffActiveAction(userId, !active);
          router.refresh();
        })
      }
      className="text-sm font-medium text-zinc-600 underline hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-50"
    >
      {active ? "Deactivate" : "Reactivate"}
    </button>
  );
}
