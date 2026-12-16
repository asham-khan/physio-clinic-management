import ExcelJS from "exceljs";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { methodLabel } from "@/lib/billing";
import { CLINIC_NAME } from "@/lib/clinic";
import {
  chargesInRange,
  moneySummary,
  outstanding,
  paymentsInRange,
  perClinician,
  rangeFromParams,
  scopeFor,
} from "@/lib/reports";

const MONEY_FMT = '"Rs" #,##0.00';
const DATE_FMT = "dd-mmm-yyyy";
const DATETIME_FMT = "dd-mmm-yyyy hh:mm";

/**
 * Excel stores dates without a timezone and exceljs writes them as UTC, so
 * shift to the clinic's wall-clock time first or every time is off by +5h.
 */
function wallClock(d: Date): Date {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000);
}

function sheet(wb: ExcelJS.Workbook, name: string, columns: Partial<ExcelJS.Column>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns;
  const header = ws.getRow(1);
  header.font = { bold: true };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFEFEF" } };
  return ws;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.active) return new Response("Please sign in.", { status: 401 });
  if (!hasPermission(user.role, "reports.ownPatients")) return new Response("Not allowed.", { status: 403 });

  const url = new URL(request.url);
  const range = rangeFromParams(url.searchParams.get("from") ?? undefined, url.searchParams.get("to") ?? undefined);
  const scope = scopeFor(user);
  const clinic = scope.kind === "clinic";

  const [summary, payments, charges, clinicians, dues] = await Promise.all([
    moneySummary(range, scope),
    paymentsInRange(range, scope),
    chargesInRange(range, scope),
    clinic ? perClinician(range) : Promise.resolve([]),
    clinic ? outstanding() : Promise.resolve(null),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = CLINIC_NAME;
  wb.created = new Date();

  // Summary
  const s = wb.addWorksheet("Summary");
  s.columns = [{ width: 28 }, { width: 22 }];
  s.addRow([clinic ? `${CLINIC_NAME} — report` : `${CLINIC_NAME} — report for ${user.name}`]).font = { bold: true, size: 14 };
  s.addRow(["Period", `${range.fromISO} to ${range.toISO}`]);
  s.addRow(["Generated", wallClock(new Date())]).getCell(2).numFmt = DATETIME_FMT;
  s.addRow(["Note", "Test/demo patient records are excluded"]);
  s.addRow([]);
  const money: [string, number][] = [
    ["Collected (total)", summary.collected.toNumber()],
    ["  Cash", summary.cash.toNumber()],
    ["  Bank transfer", summary.bank.toNumber()],
    ["Charged for sessions", summary.charged.toNumber()],
  ];
  for (const [label, value] of money) s.addRow([label, value]).getCell(2).numFmt = MONEY_FMT;
  s.addRow(["Sessions", summary.sessions]);
  s.addRow(["Payments received", summary.paymentsCount]);
  if (clinic && dues) {
    s.addRow(["New patients", summary.newPatients]);
    s.addRow([]);
    s.addRow(["Owed to the clinic (now)", dues.dues.toNumber()]).getCell(2).numFmt = MONEY_FMT;
    s.addRow(["Advances held (now)", dues.advances.toNumber()]).getCell(2).numFmt = MONEY_FMT;
  }

  // Payments
  const p = sheet(wb, "Payments", [
    { header: "Date", key: "date", width: 18, style: { numFmt: DATETIME_FMT } },
    { header: "Patient #", key: "num", width: 11 },
    { header: "Patient", key: "name", width: 26 },
    { header: "Amount", key: "amount", width: 14, style: { numFmt: MONEY_FMT } },
    { header: "Method", key: "method", width: 15 },
    { header: "For", key: "for", width: 18 },
    { header: "Note", key: "notes", width: 30 },
    { header: "Entered by", key: "by", width: 20 },
  ]);
  for (const r of payments) {
    p.addRow({
      date: wallClock(r.createdAt),
      num: r.patient.patientNumber,
      name: r.patient.fullName,
      amount: r.amount.toNumber(),
      method: methodLabel(r.method),
      for: r.visit ? `Session #${r.visit.visitNumber}` : "Advance / payment",
      notes: r.notes ?? "",
      by: r.createdBy.name,
    });
  }
  if (payments.length) {
    const total = p.addRow({ name: "Total", amount: summary.collected.toNumber() });
    total.font = { bold: true };
  }

  // Session charges
  const c = sheet(wb, "Session charges", [
    { header: "Date", key: "date", width: 14, style: { numFmt: DATE_FMT } },
    { header: "Patient #", key: "num", width: 11 },
    { header: "Patient", key: "name", width: 26 },
    { header: "Session #", key: "session", width: 10 },
    { header: "Clinician", key: "clinician", width: 20 },
    { header: "Amount", key: "amount", width: 14, style: { numFmt: MONEY_FMT } },
    { header: "Entered by", key: "by", width: 20 },
  ]);
  for (const r of charges) {
    c.addRow({
      date: wallClock(r.createdAt),
      num: r.patient.patientNumber,
      name: r.patient.fullName,
      session: r.visit.visitNumber,
      clinician: r.visit.physio?.name ?? "",
      amount: r.amount.toNumber(),
      by: r.createdBy.name,
    });
  }
  if (charges.length) {
    c.addRow({ name: "Total", amount: summary.charged.toNumber() }).font = { bold: true };
  }

  if (clinic) {
    const k = sheet(wb, "By clinician", [
      { header: "Clinician", key: "name", width: 24 },
      { header: "Sessions", key: "sessions", width: 10 },
      { header: "Charged", key: "charged", width: 14, style: { numFmt: MONEY_FMT } },
      { header: "Collected", key: "collected", width: 14, style: { numFmt: MONEY_FMT } },
    ]);
    for (const r of clinicians) {
      k.addRow({ name: r.name, sessions: r.sessions, charged: r.charged.toNumber(), collected: r.collected.toNumber() });
    }
  }

  if (dues) {
    const d = sheet(wb, "Dues", [
      { header: "Patient #", key: "num", width: 11 },
      { header: "Patient", key: "name", width: 26 },
      { header: "Phone", key: "phone", width: 16 },
      { header: "Balance due", key: "balance", width: 14, style: { numFmt: MONEY_FMT } },
    ]);
    for (const r of dues.owing) {
      d.addRow({ num: r.patientNumber, name: r.fullName, phone: r.phone ?? "", balance: r.balance.toNumber() });
    }
    if (dues.owing.length) d.addRow({ name: "Total", balance: dues.dues.toNumber() }).font = { bold: true };
  }

  const buffer = await wb.xlsx.writeBuffer();
  await logAudit(user.id, "report", "excel-export", "CREATE", { from: range.fromISO, to: range.toISO, scope: scope.kind });

  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="report_${range.fromISO}_to_${range.toISO}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
