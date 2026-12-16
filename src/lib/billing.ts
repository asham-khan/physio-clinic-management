import "server-only";
import { Prisma, type PaymentMethod, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";

/** Whoever entered an amount can change it for this long; then Owner/Admin only. */
export const EDIT_WINDOW_MS = 10 * 60 * 1000;

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
];

export function methodLabel(m: PaymentMethod): string {
  return PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;
}

// The clinic is in Pakistan: amounts are Pakistani rupees (PKR).
const moneyWhole = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 });
const moneyFraction = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", minimumFractionDigits: 2 });

/** "Rs 1,200" for whole rupees, "Rs 450.50" when there is a fraction. */
export function formatMoney(value: Prisma.Decimal | number): string {
  const n = typeof value === "number" ? value : value.toNumber();
  return (Number.isInteger(n) ? moneyWhole : moneyFraction).format(n);
}

/**
 * Parses a rupee amount typed by staff ("800", "1,200", "Rs 450.50").
 * Returns null if it isn't a valid amount of at most 2 decimals.
 */
export function parseAmount(raw: FormDataEntryValue | null): Prisma.Decimal | null {
  const cleaned = (raw?.toString() ?? "").replace(/^\s*(rs\.?|pkr)/i, "").replace(/[,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  return new Prisma.Decimal(cleaned);
}

type MoneyEntry = { createdById: string; createdAt: Date; deletedAt: Date | null };

/** Why this user can't edit this entry right now, or null if they can. */
export function editBlocker(user: User, entry: MoneyEntry, now = Date.now()): string | null {
  if (entry.deletedAt) return "This entry was removed.";
  if (hasPermission(user.role, "payments.correctAny")) return null;
  if (!hasPermission(user.role, "payments.record")) return "You can't change payment records.";
  if (entry.createdById !== user.id) return "Only the person who entered this can change it.";
  if (now - entry.createdAt.getTime() > EDIT_WINDOW_MS) {
    return "More than 10 minutes have passed — ask the clinic owner or admin to correct it.";
  }
  return null;
}

/** True when an Owner/Admin is changing an entry outside the self-edit window, so a reason is required. */
export function needsReason(user: User, entry: MoneyEntry, now = Date.now()): boolean {
  return !(entry.createdById === user.id && now - entry.createdAt.getTime() <= EDIT_WINDOW_MS);
}

export type Balance = {
  charged: Prisma.Decimal;
  paid: Prisma.Decimal;
  /** charged - paid: positive = balance due, negative = advance left. */
  balance: Prisma.Decimal;
};

const ZERO = new Prisma.Decimal(0);

export async function getPatientBalance(patientId: string): Promise<Balance> {
  const [c, p] = await Promise.all([
    prisma.visitCharge.aggregate({ where: { patientId, deletedAt: null }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { patientId, deletedAt: null }, _sum: { amount: true } }),
  ]);
  const charged = c._sum.amount ?? ZERO;
  const paid = p._sum.amount ?? ZERO;
  return { charged, paid, balance: charged.minus(paid) };
}

/** Balances for many patients in two queries (patients list). */
export async function getBalances(patientIds: string[]): Promise<Map<string, Prisma.Decimal>> {
  const [charges, payments] = await Promise.all([
    prisma.visitCharge.groupBy({
      by: ["patientId"],
      where: { patientId: { in: patientIds }, deletedAt: null },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({
      by: ["patientId"],
      where: { patientId: { in: patientIds }, deletedAt: null },
      _sum: { amount: true },
    }),
  ]);
  const out = new Map<string, Prisma.Decimal>();
  for (const c of charges) out.set(c.patientId, c._sum.amount ?? ZERO);
  for (const p of payments) {
    out.set(p.patientId, (out.get(p.patientId) ?? ZERO).minus(p._sum.amount ?? ZERO));
  }
  return out;
}

/** "Balance due Rs 300" / "Advance left Rs 500" / "All settled". */
export function balanceStatus(balance: Prisma.Decimal): { label: string; tone: "due" | "advance" | "settled" } {
  if (balance.isZero()) return { label: "All settled", tone: "settled" };
  if (balance.isPositive()) return { label: `Balance due ${formatMoney(balance)}`, tone: "due" };
  return { label: `Advance left ${formatMoney(balance.abs())}`, tone: "advance" };
}

export type LedgerRow = {
  kind: "charge" | "payment";
  id: string;
  date: Date;
  description: string;
  /** Positive for a charge, negative for a payment. */
  amount: Prisma.Decimal;
  runningBalance: Prisma.Decimal;
  enteredBy: string;
  createdById: string;
  createdAt: Date;
  deletedAt: Date | null;
};

/** Every live charge and payment for a patient, oldest first, with a running balance. */
export async function getPatientLedger(patientId: string): Promise<LedgerRow[]> {
  const [charges, payments] = await Promise.all([
    prisma.visitCharge.findMany({
      where: { patientId, deletedAt: null },
      include: { visit: true, createdBy: true },
    }),
    prisma.payment.findMany({
      where: { patientId, deletedAt: null },
      include: { visit: true, createdBy: true },
    }),
  ]);

  const rows: Omit<LedgerRow, "runningBalance">[] = [
    ...charges.map((c) => ({
      kind: "charge" as const,
      id: c.id,
      date: c.createdAt,
      description: `Session #${c.visit.visitNumber} charge`,
      amount: c.amount,
      enteredBy: c.createdBy.name,
      createdById: c.createdById,
      createdAt: c.createdAt,
      deletedAt: c.deletedAt,
    })),
    ...payments.map((p) => ({
      kind: "payment" as const,
      id: p.id,
      date: p.createdAt,
      description:
        (p.visit ? `Paid at session #${p.visit.visitNumber}` : "Advance / payment") +
        ` · ${methodLabel(p.method)}` +
        (p.notes ? ` · ${p.notes}` : ""),
      amount: p.amount.negated(),
      enteredBy: p.createdBy.name,
      createdById: p.createdById,
      createdAt: p.createdAt,
      deletedAt: p.deletedAt,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  let running = ZERO;
  return rows.map((r) => {
    running = running.plus(r.amount);
    return { ...r, runningBalance: running };
  });
}
