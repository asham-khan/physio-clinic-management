import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

/**
 * Next sequential visit number for a given patient (1st visit, 2nd visit, ...).
 * Same low-volume-collision reasoning as nextPatientNumber in patient-number.ts.
 */
export async function nextVisitNumber(
  patientId: string,
  tx: Prisma.TransactionClient = prisma
): Promise<number> {
  const count = await tx.visit.count({ where: { patientId } });
  return count + 1;
}
