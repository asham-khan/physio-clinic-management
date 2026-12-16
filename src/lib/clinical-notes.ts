import "server-only";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
import type { ClinicalNote, Prisma, User, Visit, VisitStatus } from "@prisma/client";

export const MODALITIES = [
  "IFT",
  "TENS",
  "Ultrasound",
  "Hot pack",
  "Cold pack",
  "SWD",
  "Traction",
  "Laser",
  "Taping",
  "Manual therapy",
] as const;

export type ModalitiesJson = { selected: string[]; other?: string };
export type ExerciseJson = { name: string; sets?: number; reps?: number };

/** Visit statuses in which a note can be written or revised. */
export const NOTE_ALLOWED_STATUSES: readonly VisitStatus[] = [
  "CHECKED_IN",
  "IN_PROGRESS",
  "COMPLETED",
];

type VisitLike = Pick<Visit, "physioId" | "status" | "deletedAt">;

export function canViewNotesForVisit(user: User, visit: VisitLike): boolean {
  if (!hasPermission(user.role, "clinicalNotes.view")) return false;
  if (user.role === "PHYSIO" && visit.physioId !== user.id) return false;
  return true;
}

/** Returns null if the user may write a note for this visit, else a human-readable reason. */
export function noteWriteBlocker(user: User, visit: VisitLike): string | null {
  if (!user.active || !hasPermission(user.role, "clinicalNotes.create")) {
    return "You don't have permission to write clinical notes.";
  }
  if (visit.deletedAt) return "Visit not found.";
  if (user.role === "PHYSIO" && visit.physioId !== user.id) {
    return "You can only write notes for your own visits.";
  }
  if (!NOTE_ALLOWED_STATUSES.includes(visit.status)) {
    return "Notes can only be written once the patient has checked in.";
  }
  return null;
}

/** "Squats 3x10" -> { name: "Squats", sets: 3, reps: 10 }. Blank lines dropped. */
export function parseExerciseLines(text: string | undefined): ExerciseJson[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(.*?)\s+(\d{1,3})\s*[x×*]\s*(\d{1,4})$/i);
      if (match && match[1].trim()) {
        return { name: match[1].trim(), sets: Number(match[2]), reps: Number(match[3]) };
      }
      return { name: line };
    });
}

export function asExercises(json: Prisma.JsonValue | null | undefined): ExerciseJson[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((item) => {
    if (item && typeof item === "object" && !Array.isArray(item) && typeof item.name === "string") {
      return [
        {
          name: item.name,
          sets: typeof item.sets === "number" ? item.sets : undefined,
          reps: typeof item.reps === "number" ? item.reps : undefined,
        },
      ];
    }
    return [];
  });
}

export function formatExercise(ex: ExerciseJson): string {
  return ex.sets && ex.reps ? `${ex.name} ${ex.sets}x${ex.reps}` : ex.name;
}

export function formatExercises(json: Prisma.JsonValue | null | undefined): string {
  return asExercises(json).map(formatExercise).join("\n");
}

export function asModalities(json: Prisma.JsonValue | null | undefined): ModalitiesJson {
  if (json && typeof json === "object" && !Array.isArray(json)) {
    const selected = Array.isArray(json.selected)
      ? json.selected.filter((s): s is string => typeof s === "string")
      : [];
    const other = typeof json.other === "string" && json.other ? json.other : undefined;
    return { selected, other };
  }
  return { selected: [] };
}

export function modalitiesLabel(json: Prisma.JsonValue | null | undefined): string {
  const { selected, other } = asModalities(json);
  return [...selected, ...(other ? [other] : [])].join(", ");
}

export type NoteWithAuthor = ClinicalNote & { author: User };

/** The current (non-superseded) note for a visit, if any. */
export function getHeadNote(visitId: string): Promise<NoteWithAuthor | null> {
  return prisma.clinicalNote.findFirst({
    where: { visitId, supersededBy: null },
    include: { author: true },
  });
}

/** All revisions of a visit's note, oldest first. */
export function getNoteHistory(visitId: string): Promise<NoteWithAuthor[]> {
  return prisma.clinicalNote.findMany({
    where: { visitId },
    orderBy: { createdAt: "asc" },
    include: { author: true },
  });
}

/** Latest current note on an earlier visit of the same patient (for pre-fill / reference). */
export function getPreviousNoteForPatient(
  patientId: string,
  beforeVisitNumber: number
): Promise<(NoteWithAuthor & { visit: Visit }) | null> {
  return prisma.clinicalNote.findFirst({
    where: {
      patientId,
      supersededBy: null,
      visit: { visitNumber: { lt: beforeVisitNumber }, deletedAt: null },
    },
    orderBy: { visit: { visitNumber: "desc" } },
    include: { author: true, visit: true },
  });
}
