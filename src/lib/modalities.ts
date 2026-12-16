// Clinic-wide modality list, used by patient registration and visit notes.
// Plain module (no "server-only") so client forms can import it.
export const MODALITIES = [
  "U/S Therapy",
  "SW Diathermy",
  "IRR",
  "Hot-packs",
  "Traction (Cervical)",
  "Traction (Lumbar)",
  "EMS Stimulator",
  "Tens",
  "Massager",
] as const;

/**
 * Combines ticked list items with free-typed extras ("Dry needling, Kinesio
 * taping") into one de-duplicated list, preserving order.
 */
export function mergeModalities(selected: string[], typed: string | undefined): string[] {
  const extras = (typed ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const m of [...selected, ...extras]) {
    if (!out.some((existing) => existing.toLowerCase() === m.toLowerCase())) out.push(m);
  }
  return out;
}
