"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSession, getCurrentDevice, requiresApprovedDevice, verifyPassword } from "@/lib/auth";

export async function loginAction(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return { error: "Enter both username and password." };
  }

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.active || !(await verifyPassword(user.passwordHash, password))) {
    return { error: "Invalid username or password." };
  }

  // Checked only after the password is right, so this never reveals whether
  // a username exists.
  if (requiresApprovedDevice(user.role)) {
    const device = await getCurrentDevice();
    if (!device) {
      return {
        error:
          "This account can only be used on the clinic's approved computer. If this is the clinic computer, ask the clinic owner to approve it under Staff → Approved devices.",
      };
    }
    await prisma.trustedDevice.update({ where: { id: device.id }, data: { lastUsedAt: new Date() } });
  }

  await createSession(user.id);
  redirect("/dashboard");
}
