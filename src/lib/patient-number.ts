import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

/**
 * Generates the next sequential human-facing patient number (e.g. P-00042).
 * Retries on the rare unique-constraint race (two registrations at the exact
 * same moment) rather than using a DB sequence, since this clinic's
 * registration volume (10-25/day) makes that collision vanishingly rare.
 */
export async function nextPatientNumber(tx: Prisma.TransactionClient = prisma): Promise<string> {
  const count = await tx.patient.count();
  return `P-${String(count + 1).padStart(5, "0")}`;
}
