import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { ClinicalNoteView } from "@/components/clinical-note-view";
import { VisitActions } from "@/components/visit-actions";
import { canViewNotesForVisit, getNoteHistory, noteWriteBlocker, NOTE_ALLOWED_STATUSES } from "@/lib/clinical-notes";
import { SessionBillingForm } from "@/components/billing-forms";
import { saveSessionBillingAction } from "@/app/billing/actions";
import { newSubmissionKey } from "@/lib/submission";
import { balanceStatus, editBlocker, formatMoney, getPatientBalance, methodLabel, PAYMENT_METHODS } from "@/lib/billing";

export default async function VisitDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "visits.view")) redirect("/dashboard");

  const { id } = await params;
  const visit = await prisma.visit.findUnique({
    where: { id },
    include: { patient: true, physio: true },
  });
  if (!visit || visit.deletedAt) notFound();

  const canViewNotes = canViewNotesForVisit(user, visit);
  const history = canViewNotes ? await getNoteHistory(visit.id) : [];
  const head = history.find((n) => !history.some((other) => other.supersedesId === n.id)) ?? null;
  const canWrite = noteWriteBlocker(user, visit) === null;
  const ownsOrNotPhysio = user.role !== "PHYSIO" || visit.physioId === user.id;
  const canCheckInOut = hasPermission(user.role, "visits.checkInOut") && ownsOrNotPhysio;
  const canManage = hasPermission(user.role, "visits.manage") && ownsOrNotPhysio;

  // Money for this session
  const canSeeMoney = hasPermission(user.role, "payments.view");
  const [charge, payments, balance] = canSeeMoney
    ? await Promise.all([
        prisma.visitCharge.findFirst({ where: { visitId: visit.id, deletedAt: null }, include: { createdBy: true } }),
        prisma.payment.findMany({
          where: { visitId: visit.id, deletedAt: null },
          orderBy: { createdAt: "asc" },
          include: { createdBy: true },
        }),
        getPatientBalance(visit.patientId),
      ])
    : [null, [], null];
  const canRecordMoney =
    hasPermission(user.role, "payments.record") &&
    ownsOrNotPhysio &&
    NOTE_ALLOWED_STATUSES.includes(visit.status);
  const status = balance ? balanceStatus(balance.balance) : null;

  return (
    <AppShell user={user}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
            <Link href={`/patients/${visit.patientId}`}>{visit.patient.fullName}</Link>{" "}
            <span className="text-base font-normal text-zinc-500">
              {visit.patient.patientNumber} · Visit #{visit.visitNumber}
            </span>
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {visit.scheduledAt.toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })} ·{" "}
            {visit.physio?.name ?? "No clinician assigned"} ·{" "}
            <span className="whitespace-nowrap font-medium">{visit.status.replaceAll("_", " ")}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <VisitActions
            visitId={visit.id}
            status={visit.status}
            canCheckInOut={canCheckInOut}
            canManage={canManage}
            hideWhenEmpty
          />
          {canViewNotes && canWrite && (
            <Link
              href={`/visits/${visit.id}/note`}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {head ? "Revise note" : "Write note"}
            </Link>
          )}
        </div>
      </div>

      {canViewNotes && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Clinical note</h2>
          {head ? (
            <div className="mt-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="mb-3 text-xs text-zinc-500">
                By {head.author.name} · {head.createdAt.toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                {history.length > 1 && ` · revision ${history.length}`}
              </p>
              <ClinicalNoteView note={head} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">
              No note yet.
              {!canWrite && visit.status === "SCHEDULED" && " A note can be written once the patient checks in."}
            </p>
          )}

          {history.length > 1 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-zinc-600 dark:text-zinc-400">
                Revision history ({history.length} versions)
              </summary>
              <ol className="mt-2 space-y-4">
                {[...history].reverse().map((note, i) => (
                  <li key={note.id} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                    <p className="mb-3 text-xs text-zinc-500">
                      Version {history.length - i} · {note.author.name} · {note.createdAt.toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                      {note.revisionReason && <> · Reason: {note.revisionReason}</>}
                    </p>
                    <ClinicalNoteView note={note} />
                  </li>
                ))}
              </ol>
            </details>
          )}
        </section>
      )}
      {canSeeMoney && (
        <section id="payment" className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Payment</h2>
            {status && (
              <Link href={`/patients/${visit.patientId}#payments`} className={`text-sm font-medium ${TONE[status.tone]}`}>
                Patient overall: {status.label}
              </Link>
            )}
          </div>

          {(charge || payments.length > 0) && (
            <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
              {charge && (
                <MoneyRow
                  label="Session charge"
                  amount={formatMoney(charge.amount)}
                  by={charge.createdBy.name}
                  editHref={editBlocker(user, charge) ? null : `/billing/charge/${charge.id}?from=visit`}
                />
              )}
              {payments.map((p) => (
                <MoneyRow
                  key={p.id}
                  label={`Paid · ${methodLabel(p.method)}`}
                  amount={`− ${formatMoney(p.amount)}`}
                  by={p.createdBy.name}
                  editHref={editBlocker(user, p) ? null : `/billing/payment/${p.id}?from=visit`}
                />
              ))}
            </ul>
          )}

          {canRecordMoney && balance ? (
            <div className="mt-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <SessionBillingForm
                action={saveSessionBillingAction.bind(null, visit.id)}
                methods={PAYMENT_METHODS}
                priorBalance={balance.balance.toNumber()}
                hasCharge={!!charge}
                submissionKey={newSubmissionKey()}
              />
            </div>
          ) : (
            !charge &&
            payments.length === 0 && (
              <p className="mt-2 text-sm text-zinc-500">
                {visit.status === "SCHEDULED"
                  ? "The charge can be entered once the visit has started."
                  : "No charge recorded for this session."}
              </p>
            )
          )}
        </section>
      )}
    </AppShell>
  );
}

const TONE = {
  due: "text-amber-700 dark:text-amber-400",
  advance: "text-green-700 dark:text-green-400",
  settled: "text-zinc-600 dark:text-zinc-400",
} as const;

function MoneyRow({
  label,
  amount,
  by,
  editHref,
}: {
  label: string;
  amount: string;
  by: string;
  editHref: string | null;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
      <span>
        {label} <span className="text-zinc-500">· {by}</span>
      </span>
      <span className="flex items-center gap-3">
        <span className="font-medium tabular-nums">{amount}</span>
        {editHref && (
          <Link href={editHref} className="text-zinc-500 underline">
            Edit
          </Link>
        )}
      </span>
    </li>
  );
}
