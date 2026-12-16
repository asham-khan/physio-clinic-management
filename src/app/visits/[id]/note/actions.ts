"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { MODALITIES, noteWriteBlocker, parseExerciseLines } from "@/lib/clinical-notes";
import { runOnce } from "@/lib/submission";

function emptyToUndefined(value: FormDataEntryValue | null): string | undefined {
  const str = value?.toString().trim();
  return str ? str : undefined;
}

const painScore = z.coerce
  .number({ error: "Pain score must be a number" })
  .int("Pain score must be a whole number")
  .min(0, "Pain score must be between 0 and 10")
  .max(10, "Pain score must be between 0 and 10")
  .optional();

const noteSchema = z.object({
  painScoreBefore: painScore,
  painScoreAfter: painScore,
  assessmentText: z.string().optional(),
  treatmentText: z.string().optional(),
  modalitiesSelected: z.array(z.enum(MODALITIES)),
  modalitiesOther: z.string().optional(),
  exercisesText: z.string().optional(),
  patientResponseText: z.string().optional(),
  progressNotes: z.string().optional(),
  homeExercisePlanText: z.string().optional(),
  nextSessionPlanText: z.string().optional(),
  revisionReason: z.string().optional(),
});

/**
 * Creates the first note for a visit (supersedesId = null) or a revision of
 * the current note. Never updates or deletes an existing ClinicalNote row.
 */
export async function saveClinicalNoteAction(
  visitId: string,
  supersedesId: string | null,
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const user = await requirePermission("clinicalNotes.create");

  const visit = await prisma.visit.findUnique({ where: { id: visitId } });
  if (!visit) return { error: "Visit not found." };
  const blocker = noteWriteBlocker(user, visit);
  if (blocker) return { error: blocker };

  const parsed = noteSchema.safeParse({
    painScoreBefore: emptyToUndefined(formData.get("painScoreBefore")),
    painScoreAfter: emptyToUndefined(formData.get("painScoreAfter")),
    assessmentText: emptyToUndefined(formData.get("assessmentText")),
    treatmentText: emptyToUndefined(formData.get("treatmentText")),
    modalitiesSelected: formData.getAll("modalities").map(String),
    modalitiesOther: emptyToUndefined(formData.get("modalitiesOther")),
    exercisesText: emptyToUndefined(formData.get("exercisesText")),
    patientResponseText: emptyToUndefined(formData.get("patientResponseText")),
    progressNotes: emptyToUndefined(formData.get("progressNotes")),
    homeExercisePlanText: emptyToUndefined(formData.get("homeExercisePlanText")),
    nextSessionPlanText: emptyToUndefined(formData.get("nextSessionPlanText")),
    revisionReason: emptyToUndefined(formData.get("revisionReason")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const data = parsed.data;

  if (supersedesId && !data.revisionReason) {
    return { error: "Please give a reason for revising this note." };
  }

  const exercises = parseExerciseLines(data.exercisesText);
  const hasContent =
    data.painScoreBefore !== undefined ||
    data.painScoreAfter !== undefined ||
    data.assessmentText ||
    data.treatmentText ||
    data.modalitiesSelected.length > 0 ||
    data.modalitiesOther ||
    exercises.length > 0 ||
    data.patientResponseText ||
    data.progressNotes ||
    data.homeExercisePlanText ||
    data.nextSessionPlanText;
  if (!hasContent) return { error: "The note is empty." };

  const STALE = "This note was changed by someone else. Reload the page and try again.";

  let result: Awaited<ReturnType<typeof runOnce>>;
  try {
    result = await runOnce(formData, user.id, async (tx) => {
      // Serialize note writes per visit so two simultaneous first notes can't
      // both see "no head" and fork the chain.
      await tx.$queryRaw`SELECT id FROM "Visit" WHERE id = ${visitId} FOR UPDATE`;
      const head = await tx.clinicalNote.findFirst({
        where: { visitId, supersededBy: null },
        select: { id: true },
      });
      // First note: there must be no head yet. Revision: the head must be the
      // note the form was opened on. Otherwise someone saved in between.
      if ((head?.id ?? null) !== supersedesId) throw new StaleNoteError();

      await tx.clinicalNote.create({
        data: {
          visitId,
          patientId: visit.patientId,
          authorId: user.id,
          painScoreBefore: data.painScoreBefore,
          painScoreAfter: data.painScoreAfter,
          assessmentText: data.assessmentText,
          treatmentText: data.treatmentText,
          modalities: { selected: data.modalitiesSelected, other: data.modalitiesOther },
          exercises,
          patientResponseText: data.patientResponseText,
          progressNotes: data.progressNotes,
          homeExercisePlanText: data.homeExercisePlanText,
          nextSessionPlanText: data.nextSessionPlanText,
          supersedesId,
          revisionReason: supersedesId ? data.revisionReason : undefined,
        },
      });

      if (!supersedesId && visit.status === "CHECKED_IN") {
        await tx.visit.update({ where: { id: visitId }, data: { status: "IN_PROGRESS" } });
      }
      return `/visits/${visitId}`;
    });
  } catch (err) {
    if (err instanceof StaleNoteError) return { error: STALE };
    // Unique constraint on supersedesId: two revisions of the same note raced.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: STALE };
    }
    throw err;
  }

  if (!result.replay && !supersedesId && visit.status === "CHECKED_IN") {
    await logAudit(user.id, "visit", visitId, "UPDATE", {
      before: visit.status,
      after: "IN_PROGRESS",
    });
  }

  redirect(result.path);
}

class StaleNoteError extends Error {}
