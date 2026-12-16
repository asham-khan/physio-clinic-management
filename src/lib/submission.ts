import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SUBMISSION_FIELD } from "@/components/submission-key-input";

export { SUBMISSION_FIELD };

/**
 * Protection against the same form being applied twice — e.g. the network
 * drops after the server saved a payment but before the phone got the reply,
 * and the request is retried (automatically, or by tapping Save again).
 *
 * Each form carries a one-time key rendered by the server. A submission's
 * identity is sha256(key + submitted values): an identical retry is detected
 * and skipped, while a genuinely different entry still goes through.
 */
const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

/** Fresh key for a server-rendered form. */
export function newSubmissionKey(): string {
  return randomUUID();
}

function submissionId(formData: FormData): string | null {
  const key = formData.get(SUBMISSION_FIELD)?.toString() ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(key)) return null;
  const values = [...formData.entries()]
    .filter(([name]) => name !== SUBMISSION_FIELD && !name.startsWith("$ACTION"))
    .map(([name, v]) => [name, typeof v === "string" ? v : `file:${v.name}:${v.size}`])
    .sort(([a, x], [b, y]) => (a + x).localeCompare(b + y));
  return createHash("sha256").update(key).update(JSON.stringify(values)).digest("hex");
}

export type OnceResult = { path: string; replay: boolean };

/**
 * Runs `work` in a transaction at most once per submission. `work` returns
 * the page to go to afterwards; a replayed submission returns that same page
 * without running `work` again. Without a key (old page, no JS) it just runs.
 */
export async function runOnce(
  formData: FormData,
  userId: string,
  work: (tx: Prisma.TransactionClient) => Promise<string>
): Promise<OnceResult> {
  const id = submissionId(formData);
  if (!id) return { path: await prisma.$transaction(work), replay: false };

  const seen = await prisma.submissionKey.findUnique({ where: { id } });
  if (seen && seen.userId === userId) return { path: seen.resultPath, replay: true };

  try {
    const path = await prisma.$transaction(async (tx) => {
      const p = await work(tx);
      // Same transaction: if the save rolls back, so does the key.
      await tx.submissionKey.create({ data: { id, userId, resultPath: p } });
      return p;
    });
    if (Math.random() < 0.05) {
      await prisma.submissionKey.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } } });
    }
    return { path, replay: false };
  } catch (err) {
    // Two copies of the same submission raced; the other one won and its work
    // is committed, ours rolled back. Treat this one as the replay.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await prisma.submissionKey.findUnique({ where: { id } });
      if (winner && winner.userId === userId) return { path: winner.resultPath, replay: true };
    }
    throw err;
  }
}
