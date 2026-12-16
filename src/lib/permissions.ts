import type { Role } from "@prisma/client";

export const PERMISSIONS = {
  "patients.view": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO", "ASSISTANT"],
  // No front desk at this clinic: physios register and update patients themselves.
  "patients.create": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO"],
  "patients.edit": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO"],
  "patients.editClinicalFields": ["OWNER", "ADMIN", "PHYSIO"],
  "patients.delete": ["OWNER", "ADMIN"],

  "visits.view": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO", "ASSISTANT"],
  // Physios run their own visits; they may only change visits assigned to them
  // (enforced in src/app/visits/actions.ts).
  "visits.manage": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO"],
  "visits.checkInOut": ["OWNER", "ADMIN", "RECEPTIONIST", "ASSISTANT", "PHYSIO"],

  "clinicalNotes.view": ["OWNER", "ADMIN", "PHYSIO"],
  "clinicalNotes.create": ["OWNER", "ADMIN", "PHYSIO"],

  // Clinicians handle money at the end of each session (no front desk).
  "payments.view": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO"],
  "payments.record": ["OWNER", "ADMIN", "RECEPTIONIST", "PHYSIO"],
  // Whoever entered an amount may fix it within the edit window (see
  // src/lib/billing.ts); after that, only these roles can.
  "payments.correctAny": ["OWNER", "ADMIN"],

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

// Roles that treat patients: can be a patient's assigned clinician or a
// visit's clinician. The Owner is also a doctor who sees patients.
export const CLINICIAN_ROLES: readonly Role[] = ["OWNER", "PHYSIO"];

export function isClinician(role: Role): boolean {
  return CLINICIAN_ROLES.includes(role);
}

// Roles expected to only ever log in from the clinic's own device. Not a hard
// network block (see plan: dynamic IPs make that fragile) — used for the
// session fingerprint check and login-anomaly reporting instead.
export const CLINIC_DEVICE_ONLY_ROLES: readonly Role[] = [
  "RECEPTIONIST",
  "PHYSIO",
  "ASSISTANT",
];
