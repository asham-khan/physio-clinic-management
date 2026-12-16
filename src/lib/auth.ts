import "server-only";
import { cookies, headers } from "next/headers";
import argon2 from "argon2";
import { prisma } from "@/lib/prisma";
import { hasPermission, CLINIC_DEVICE_ONLY_ROLES, type Permission } from "@/lib/permissions";
import type { User } from "@prisma/client";

const SESSION_COOKIE = "clinic_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}

function fingerprint(ip: string | null, userAgent: string | null): string {
  return `${ip ?? ""}|${userAgent ?? ""}`;
}

async function requestFingerprint() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
  const userAgent = h.get("user-agent");
  return { ip, userAgent, fp: fingerprint(ip, userAgent) };
}

export async function createSession(userId: string): Promise<void> {
  const { ip, userAgent } = await requestFingerprint();
  const session = await prisma.session.create({
    data: {
      userId,
      ip: ip ?? undefined,
      userAgent: userAgent ?? undefined,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, session.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: session.expiresAt,
    path: "/",
  });
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE)?.value;
  if (sessionId) {
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
  }
  cookieStore.delete(SESSION_COOKIE);
}

/**
 * Loads the current user from the session cookie. For clinic-device-only
 * roles (receptionist/physio/assistant), a mismatched IP/user-agent
 * fingerprint invalidates the session and forces re-login rather than
 * silently trusting a request from an unexpected network (see RBAC plan).
 */
export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;

  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return null;

  if (CLINIC_DEVICE_ONLY_ROLES.includes(session.user.role)) {
    const { fp } = await requestFingerprint();
    const storedFp = fingerprint(session.ip, session.userAgent);
    if (fp !== storedFp) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      return null;
    }
  }

  return session.user;
}

export class ForbiddenError extends Error {
  constructor() {
    super("Forbidden");
    this.name = "ForbiddenError";
  }
}

export class UnauthenticatedError extends Error {
  constructor() {
    super("Not authenticated");
    this.name = "UnauthenticatedError";
  }
}

/** Throws if there is no logged-in user or they lack the given permission. */
export async function requirePermission(permission: Permission): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthenticatedError();
  if (!user.active || !hasPermission(user.role, permission)) throw new ForbiddenError();
  return user;
}

export const MIN_PASSWORD_LENGTH = 8;

/**
 * Signs a user out everywhere by deleting their sessions. Pass
 * `keepCurrent: true` to leave the caller's own session (this browser) alive.
 */
export async function revokeSessions(userId: string, opts: { keepCurrent?: boolean } = {}): Promise<void> {
  let currentId: string | undefined;
  if (opts.keepCurrent) {
    const cookieStore = await cookies();
    currentId = cookieStore.get(SESSION_COOKIE)?.value;
  }
  await prisma.session.deleteMany({
    where: { userId, ...(currentId ? { id: { not: currentId } } : {}) },
  });
}
