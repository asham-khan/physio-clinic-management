import type { Role } from "@prisma/client";

export const PERMISSIONS = {
  "patients.view": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO", "ASSISTANT"],
  "patients.create": ["OWNER", "ADMIN", "RECEPTIONIST"],
  "patients.edit": ["OWNER", "ADMIN", "RECEPTIONIST"],
  "patients.editClinicalFields": ["OWNER", "ADMIN", "PHYSIO"],
  "patients.delete": ["OWNER", "ADMIN"],

  "visits.view": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO", "ASSISTANT"],
  "visits.manage": ["OWNER", "ADMIN", "RECEPTIONIST"],
  "visits.checkInOut": ["OWNER", "ADMIN", "RECEPTIONIST", "ASSISTANT"],

  "clinicalNotes.view": ["OWNER", "ADMIN", "PHYSIO"],
  "clinicalNotes.create": ["OWNER", "ADMIN", "PHYSIO"],

  "payments.view": ["OWNER", "ADMIN", "RECEPTIONIST"],
  "payments.record": ["OWNER", "ADMIN", "RECEPTIONIST"],
  "payments.discount.authorize": ["OWNER", "ADMIN"],

  "staff.manage": ["OWNER", "ADMIN"],
  "staff.viewOwnAttendance": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO", "ASSISTANT"],

  "reports.full": ["OWNER", "ADMIN"],
  "reports.todaySummary": ["OWNER", "ADMIN", "RECEPTIONIST"],
  "reports.ownPatients": ["OWNER", "ADMIN", "PHYSIO"],

  "users.manage": ["OWNER", "ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

// Roles expected to only ever log in from the clinic's own device. Not a hard
// network block (see plan: dynamic IPs make that fragile) — used for the
// session fingerprint check and login-anomaly reporting instead.
export const CLINIC_DEVICE_ONLY_ROLES: readonly Role[] = [
  "RECEPTIONIST",
  "PHYSIO",
  "ASSISTANT",
];
