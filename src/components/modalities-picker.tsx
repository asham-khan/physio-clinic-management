"use client";

import { useEffect, useRef, useState } from "react";
import { MODALITIES } from "@/lib/modalities";

/**
 * Dropdown with a tick-list of the clinic's modalities plus a free-text box
 * for anything not on the list. Submits checked items under `name` and the
 * typed text under `${name}Other` (comma-separated).
 */
export function ModalitiesPicker({
  name,
  label,
  defaultValue = [],
}: {
  name: string;
  label: string;
  defaultValue?: string[];
}) {
  const listed = MODALITIES as readonly string[];
  const [selected, setSelected] = useState<string[]>(defaultValue.filter((m) => listed.includes(m)));
  const [typed, setTyped] = useState(defaultValue.filter((m) => !listed.includes(m)).join(", "));
  const detailsRef = useRef<HTMLDetailsElement>(null);

  // Close the dropdown when clicking anywhere outside it.
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const el = detailsRef.current;
      if (el?.open && !el.contains(e.target as Node)) el.open = false;
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  function toggle(m: string) {
    setSelected((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  }

  const typedItems = typed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const summary = [...selected, ...typedItems].join(", ");

  return (
    <div className="space-y-1">
      <span id={`${name}-label`} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </span>
      <details ref={detailsRef} className="group relative">
        <summary
          aria-labelledby={`${name}-label`}
          className="flex w-full cursor-pointer list-none items-center justify-between gap-2 rounded-md border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900 [&::-webkit-details-marker]:hidden"
        >
          <span className={summary ? "truncate" : "text-zinc-400"}>{summary || "Select modalities"}</span>
          <span aria-hidden className="text-zinc-500 transition-transform group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="absolute z-10 mt-1 w-full space-y-1 rounded-md border border-zinc-300 bg-white p-2 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
          {listed.map((m) => (
            <label
              key={m}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <input
                type="checkbox"
                name={name}
                value={m}
                checked={selected.includes(m)}
                onChange={() => toggle(m)}
                className="h-5 w-5 shrink-0"
              />
              {m}
            </label>
          ))}
          <div className="border-t border-zinc-200 px-2 pt-2 dark:border-zinc-800">
            <label htmlFor={`${name}Other`} className="text-xs text-zinc-500">
              Other (type, separate with commas)
            </label>
            <input
              id={`${name}Other`}
              name={`${name}Other`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="e.g. Dry needling, Kinesio taping"
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1.5 text-sm focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
        </div>
      </details>
    </div>
  );
}
