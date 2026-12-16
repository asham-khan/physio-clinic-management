import "server-only";

/**
 * Display name of the clinic, from the CLINIC_NAME env var (set in .env on
 * each machine) so the real name never lives in the repository.
 */
export const CLINIC_NAME = process.env.CLINIC_NAME?.trim() || "Physiotherapy Clinic";

/** Label under the home-screen icon (keep it short, ~12 characters). */
export const CLINIC_SHORT_NAME =
  process.env.CLINIC_SHORT_NAME?.trim() || (CLINIC_NAME.length <= 12 ? CLINIC_NAME : "Clinic");
