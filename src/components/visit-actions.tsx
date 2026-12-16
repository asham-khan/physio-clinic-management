"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { VisitStatus } from "@prisma/client";
import {
  checkInVisitAction,
  checkOutVisitAction,
  markNoShowAction,
  cancelVisitAction,
} from "@/app/visits/actions";

export function VisitActions({
  visitId,
  status,
  canCheckInOut,
  canManage,
  hideWhenEmpty = false,
}: {
  visitId: string;
  status: VisitStatus;
  canCheckInOut: boolean;
  canManage: boolean;
  hideWhenEmpty?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function run(action: (id: string) => Promise<void>) {
    startTransition(async () => {
      await action(visitId);
      router.refresh();
    });
  }

  const buttons: { label: string; action: () => void; show: boolean }[] = [
    {
      label: "Check in",
      action: () => run(checkInVisitAction),
      show: canCheckInOut && status === "SCHEDULED",
    },
    {
      label: "Check out",
      action: () => run(checkOutVisitAction),
      show: canCheckInOut && (status === "CHECKED_IN" || status === "IN_PROGRESS"),
    },
    {
      label: "No-show",
      action: () => run(markNoShowAction),
      show: canManage && status === "SCHEDULED",
    },
    {
      label: "Cancel",
      action: () => run(cancelVisitAction),
      show: canManage && status === "SCHEDULED",
    },
  ].filter((b) => b.show);

  if (buttons.length === 0) return hideWhenEmpty ? null : <span className="text-zinc-400">—</span>;

  return (
    <div className="flex gap-2">
      {buttons.map((b) => (
        <button
          key={b.label}
          type="button"
          disabled={pending}
          onClick={b.action}
          className="text-sm font-medium text-zinc-600 underline hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          {b.label}
        </button>
      ))}
    </div>
  );
}
