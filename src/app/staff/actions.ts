"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  requirePermission,
  hashPassword,
  revokeSessions,
  MIN_PASSWORD_LENGTH,
  approveThisDevice,
  getCurrentDevice,
} from "@/lib/auth";
import { CLINIC_DEVICE_ONLY_ROLES } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";

const ASSIGNABLE_ROLES = ["ADMIN", "RECEPTIONIST", "PHYSIO", "ASSISTANT"] as const;

const staffSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .regex(/^[a-z0-9._-]+$/, "Username can only contain lowercase letters, numbers, . _ -"),
  role: z.enum(ASSIGNABLE_ROLES),
  phone: z.string().optional(),
  password: z.string().min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`),
});

export async function createStaffAction(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const actor = await requirePermission("staff.manage");

  const parsed = staffSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    role: formData.get("role"),
    phone: formData.get("phone")?.toString().trim() || undefined,
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const existing = await prisma.user.findUnique({ where: { username: parsed.data.username } });
  if (existing) return { error: "That username is already taken." };

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      username: parsed.data.username,
      role: parsed.data.role,
      phone: parsed.data.phone,
      passwordHash,
    },
  });

  await logAudit(actor.id, "user", user.id, "CREATE", { name: user.name, role: user.role });
  redirect("/staff");
}

export async function setStaffActiveAction(userId: string, active: boolean): Promise<void> {
  const actor = await requirePermission("staff.manage");

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.role === "OWNER") return;

  await prisma.user.update({ where: { id: userId }, data: { active } });
  await logAudit(actor.id, "user", userId, "UPDATE", { active });
}

const resetSchema = z
  .object({
    password: z.string().min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match" });

/**
 * Owner/Admin sets a new password for another account (including the Owner,
 * so a forgotten Owner password can be recovered). Signs that person out of
 * every device. Your own password is changed on /account instead.
 */
export async function resetStaffPasswordAction(
  userId: string,
  _prevState: { error?: string; ok?: boolean } | undefined,
  formData: FormData
): Promise<{ error?: string; ok?: boolean }> {
  const actor = await requirePermission("staff.manage");
  if (userId === actor.id) return { error: "Change your own password from My account." };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "Account not found." };

  const parsed = resetSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(parsed.data.password) },
  });
  await revokeSessions(userId);
  // Never log the hash — just that it changed and how.
  await logAudit(actor.id, "user", userId, "UPDATE", { field: "password", via: "reset" });
  return { ok: true };
}

/** Owner/Admin approves the browser they're using now (e.g. the clinic laptop). */
export async function approveThisDeviceAction(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const actor = await requirePermission("staff.manage");
  const name = formData.get("name")?.toString().trim().slice(0, 60);
  if (!name) return { error: "Give this device a name, e.g. “Clinic laptop”." };
  if (await getCurrentDevice()) return { error: "This device is already approved." };

  const device = await approveThisDevice(name, actor.id);
  await logAudit(actor.id, "device", device.id, "CREATE", { name });
  redirect("/staff#devices");
}

/**
 * Revoke an approved device. Clinic-only staff signed in on it are signed out
 * on their next click (getCurrentUser re-checks the device every request).
 */
export async function revokeDeviceAction(deviceId: string): Promise<void> {
  const actor = await requirePermission("staff.manage");
  const device = await prisma.trustedDevice.findUnique({ where: { id: deviceId } });
  if (!device || device.revokedAt) return;
  await prisma.trustedDevice.update({ where: { id: deviceId }, data: { revokedAt: new Date() } });
  await logAudit(actor.id, "device", deviceId, "UPDATE", { revoked: true, name: device.name });
  // Belt and braces: end every clinic-only session so nobody stays signed in.
  await prisma.session.deleteMany({ where: { user: { role: { in: [...CLINIC_DEVICE_ONLY_ROLES] } } } });
  redirect("/staff#devices");
}
