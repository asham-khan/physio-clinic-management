import "server-only";

/**
 * Display name of the clinic, from the CLINIC_NAME env var (set in .env on
 * each machine) so the real name never lives in the repository.
 */
export const CLINIC_NAME = process.env.CLINIC_NAME?.trim() || "Physiotherapy Clinic";
