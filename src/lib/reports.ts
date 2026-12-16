import "server-only";
import { Prisma, type User, type VisitStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CLINICIAN_ROLES, hasPermission } from "@/lib/permissions";
import { getBalances } from "@/lib/billing";

// All dates here use the server's local timezone (TZ, set to Asia/Karachi in
// docker-compose), so "today" and "this month" match the clinic's clock.

const ZERO = new Prisma.Decimal(0);
/** Real patients only: test/demo records never count in reports. */
const REAL_PATIENT = { isTestRecord: false, deletedAt: null } as const;
const STARTED: VisitStatus[] = ["CHECKED_IN", "IN_PROGRESS", "COMPLETED"];

export type DateRange = { from: Date; to: Date /* exclusive */; fromISO: string; toISO: string /* inclusive */ };

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseISO(s: string | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function startOfToday(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function makeRange(from: Date, toInclusive: Date): DateRange {
  return { from, to: addDays(toInclusive, 1), fromISO: isoDate(from), toISO: isoDate(toInclusive) };
}

export function todayRange(now = new Date()): DateRange {
  const t = startOfToday(now);
  return makeRange(t, t);
}

export function monthRange(now = new Date()): DateRange {
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return makeRange(first, last);
}

export const PRESETS = [
  { key: "today", label: "Today" },
  { key: "month", label: "This month" },
  { key: "lastMonth", label: "Last month" },
  { key: "year", label: "This year" },
] as const;

export function presetRange(key: string, now = new Date()): DateRange | null {
  switch (key) {
    case "today":
      return todayRange(now);
    case "month":
      return monthRange(now);
    case "lastMonth":
      return monthRange(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    case "year":
      return makeRange(new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear(), 11, 31));
    default:
      return null;
  }
}

/** From ?from=&to= (inclusive dates); falls back to this month. Max ~3 years. */
export function rangeFromParams(fromRaw?: string, toRaw?: string): DateRange {
  const from = parseISO(fromRaw);
  const to = parseISO(toRaw);
  if (!from || !to || to < from || to.getTime() - from.getTime() > 3 * 366 * 86400000) return monthRange();
  return makeRange(from, to);
}

/** Who a report is about: everyone (Owner/Admin) or just one clinician. */
export type Scope = { kind: "clinic" } | { kind: "clinician"; userId: string };

export function scopeFor(user: User): Scope {
  return hasPermission(user.role, "reports.full") ? { kind: "clinic" } : { kind: "clinician", userId: user.id };
}

const visitScope = (scope: Scope) => (scope.kind === "clinician" ? { physioId: scope.userId } : {});

// ---------- Dashboard: today and things needing attention ----------

export async function todayVisitCounts(scope: Scope) {
  const { from, to } = todayRange();
  const rows = await prisma.visit.groupBy({
    by: ["status"],
    where: { deletedAt: null, scheduledAt: { gte: from, lt: to }, patient: REAL_PATIENT, ...visitScope(scope) },
    _count: { _all: true },
  });
  const by = Object.fromEntries(rows.map((r) => [r.status, r._count._all])) as Partial<Record<VisitStatus, number>>;
  return {
    booked: by.SCHEDULED ?? 0,
    inClinic: (by.CHECKED_IN ?? 0) + (by.IN_PROGRESS ?? 0),
    done: by.COMPLETED ?? 0,
    missed: (by.NO_SHOW ?? 0) + (by.CANCELLED ?? 0),
  };
}

/** Started visits in the last `days` days that still have no clinical note. */
export function visitsMissingNotes(scope: Scope, days = 14) {
  return prisma.visit.findMany({
    where: {
      deletedAt: null,
      status: { in: STARTED },
      scheduledAt: { gte: addDays(startOfToday(), -days) },
      clinicalNotes: { none: {} },
      patient: REAL_PATIENT,
      ...visitScope(scope),
    },
    orderBy: { scheduledAt: "desc" },
    take: 20,
    include: { patient: true, physio: true },
  });
}

/** Started visits in the last `days` days with no session charge entered. */
export function visitsMissingCharges(scope: Scope, days = 14) {
  return prisma.visit.findMany({
    where: {
      deletedAt: null,
      status: { in: ["IN_PROGRESS", "COMPLETED"] },
      scheduledAt: { gte: addDays(startOfToday(), -days) },
      charges: { none: { deletedAt: null } },
      patient: REAL_PATIENT,
      ...visitScope(scope),
    },
    orderBy: { scheduledAt: "desc" },
    take: 20,
    include: { patient: true, physio: true },
  });
}

// ---------- Money over a date range ----------

export type MoneySummary = {
  sessions: number;
  charged: Prisma.Decimal;
  collected: Prisma.Decimal;
  cash: Prisma.Decimal;
  bank: Prisma.Decimal;
  paymentsCount: number;
  newPatients: number;
};

/**
 * For a clinician: sessions they treated, charges on their visits, and money
 * they recorded. For the clinic: everything.
 */
export async function moneySummary(range: DateRange, scope: Scope): Promise<MoneySummary> {
  const paymentWhere: Prisma.PaymentWhereInput = {
    deletedAt: null,
    createdAt: { gte: range.from, lt: range.to },
    patient: REAL_PATIENT,
    ...(scope.kind === "clinician" ? { createdById: scope.userId } : {}),
  };
  const [sessions, charged, byMethod, newPatients] = await Promise.all([
    prisma.visit.count({
      where: { deletedAt: null, status: { in: STARTED }, scheduledAt: { gte: range.from, lt: range.to }, patient: REAL_PATIENT, ...visitScope(scope) },
    }),
    prisma.visitCharge.aggregate({
      where: {
        deletedAt: null,
        createdAt: { gte: range.from, lt: range.to },
        patient: REAL_PATIENT,
        ...(scope.kind === "clinician" ? { visit: { physioId: scope.userId } } : {}),
      },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({ by: ["method"], where: paymentWhere, _sum: { amount: true }, _count: { _all: true } }),
    scope.kind === "clinic"
      ? prisma.patient.count({ where: { ...REAL_PATIENT, registrationDate: { gte: range.from, lt: range.to } } })
      : Promise.resolve(0),
  ]);
  const cash = byMethod.find((m) => m.method === "CASH")?._sum.amount ?? ZERO;
  const bank = byMethod.find((m) => m.method === "BANK_TRANSFER")?._sum.amount ?? ZERO;
  return {
    sessions,
    charged: charged._sum.amount ?? ZERO,
    collected: cash.plus(bank),
    cash,
    bank,
    paymentsCount: byMethod.reduce((n, m) => n + m._count._all, 0),
    newPatients,
  };
}

export type ClinicianRow = {
  id: string;
  name: string;
  sessions: number;
  charged: Prisma.Decimal;
  collected: Prisma.Decimal;
};

/** Per-clinician breakdown (clinic scope only). */
export async function perClinician(range: DateRange): Promise<ClinicianRow[]> {
  const clinicians = await prisma.user.findMany({
    where: { role: { in: [...CLINICIAN_ROLES] } },
    orderBy: { name: "asc" },
  });
  const ids = clinicians.map((c) => c.id);
  const [sessions, charges, payments] = await Promise.all([
    prisma.visit.groupBy({
      by: ["physioId"],
      where: { deletedAt: null, status: { in: STARTED }, scheduledAt: { gte: range.from, lt: range.to }, patient: REAL_PATIENT, physioId: { in: ids } },
      _count: { _all: true },
    }),
    prisma.visitCharge.findMany({
      where: { deletedAt: null, createdAt: { gte: range.from, lt: range.to }, patient: REAL_PATIENT },
      select: { amount: true, visit: { select: { physioId: true } } },
    }),
    prisma.payment.groupBy({
      by: ["createdById"],
      where: { deletedAt: null, createdAt: { gte: range.from, lt: range.to }, patient: REAL_PATIENT },
      _sum: { amount: true },
    }),
  ]);
  const chargedBy = new Map<string, Prisma.Decimal>();
  for (const c of charges) {
    const k = c.visit.physioId ?? "";
    chargedBy.set(k, (chargedBy.get(k) ?? ZERO).plus(c.amount));
  }
  return clinicians
    .map((c) => ({
      id: c.id,
      name: c.name + (c.active ? "" : " (inactive)"),
      sessions: sessions.find((s) => s.physioId === c.id)?._count._all ?? 0,
      charged: chargedBy.get(c.id) ?? ZERO,
      collected: payments.find((p) => p.createdById === c.id)?._sum.amount ?? ZERO,
    }))
    .filter((r) => r.sessions > 0 || !r.charged.isZero() || !r.collected.isZero() || clinicians.find((c) => c.id === r.id)?.active);
}

export type DueRow = { id: string; patientNumber: string; fullName: string; phone: string | null; balance: Prisma.Decimal };

/** Patients who owe money (largest first) plus clinic-wide totals. */
export async function outstanding() {
  const patients = await prisma.patient.findMany({
    where: REAL_PATIENT,
    select: { id: true, patientNumber: true, fullName: true, phone: true },
  });
  const balances = await getBalances(patients.map((p) => p.id));
  let dues = ZERO;
  let advances = ZERO;
  const owing: DueRow[] = [];
  for (const p of patients) {
    const b = balances.get(p.id) ?? ZERO;
    if (b.isPositive() && !b.isZero()) {
      dues = dues.plus(b);
      owing.push({ ...p, balance: b });
    } else if (b.isNegative()) {
      advances = advances.plus(b.abs());
    }
  }
  owing.sort((a, b) => b.balance.comparedTo(a.balance));
  return { dues, advances, owing };
}

/** Individual payments in range, newest first (for the list and Excel). */
export function paymentsInRange(range: DateRange, scope: Scope) {
  return prisma.payment.findMany({
    where: {
      deletedAt: null,
      createdAt: { gte: range.from, lt: range.to },
      patient: REAL_PATIENT,
      ...(scope.kind === "clinician" ? { createdById: scope.userId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { patient: true, visit: true, createdBy: true },
  });
}

/** Individual session charges in range, newest first (for Excel). */
export function chargesInRange(range: DateRange, scope: Scope) {
  return prisma.visitCharge.findMany({
    where: {
      deletedAt: null,
      createdAt: { gte: range.from, lt: range.to },
      patient: REAL_PATIENT,
      ...(scope.kind === "clinician" ? { visit: { physioId: scope.userId } } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { patient: true, visit: { include: { physio: true } }, createdBy: true },
  });
}
