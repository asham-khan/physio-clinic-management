"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission, hashPassword } from "@/lib/auth";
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
  password: z.string().min(8, "Password must be at least 8 characters"),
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
