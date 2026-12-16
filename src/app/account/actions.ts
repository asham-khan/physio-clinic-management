"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getCurrentUser,
  hashPassword,
  verifyPassword,
  revokeSessions,
  UnauthenticatedError,
  MIN_PASSWORD_LENGTH,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";

const schema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    password: z.string().min(MIN_PASSWORD_LENGTH, `New password must be at least ${MIN_PASSWORD_LENGTH} characters`),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "New passwords don't match" });

/** Any logged-in user changes their own password; other devices are signed out. */
export async function changeOwnPasswordAction(
  _prevState: { error?: string; ok?: boolean } | undefined,
  formData: FormData
): Promise<{ error?: string; ok?: boolean }> {
  const user = await getCurrentUser();
  if (!user || !user.active) throw new UnauthenticatedError();

  const parsed = schema.safeParse({
    current: formData.get("current"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (!(await verifyPassword(user.passwordHash, parsed.data.current))) {
    return { error: "Current password is incorrect." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.password) },
  });
  await revokeSessions(user.id, { keepCurrent: true });
  await logAudit(user.id, "user", user.id, "UPDATE", { field: "password", via: "self" });
  return { ok: true };
}
