"use client";

import { useOffline } from "next/offline";

/** Shown on every page while the connection is down (needs experimental.useOffline). */
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-black"
    >
      No internet connection. Anything you save will go through when the connection is back — don&apos;t close the app.
    </div>
  );
}
