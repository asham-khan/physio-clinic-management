import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission, CLINICIAN_ROLES } from "@/lib/permissions";
import { startVisitNowAction } from "@/app/visits/actions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { PatientForm } from "@/components/patient-form";
import { updatePatientAction, updatePatientClinicalFieldsAction } from "../actions";
import { ClinicalFieldsForm } from "@/components/clinical-fields-form";
import { modalitiesLabel } from "@/lib/clinical-notes";
import { RecordPaymentForm } from "@/components/billing-forms";
import { recordPaymentAction } from "@/app/billing/actions";
import { newSubmissionKey } from "@/lib/submission";
import { SubmissionKeyInput } from "@/components/submission-key-input";
import { balanceStatus, editBlocker, formatMoney, getPatientBalance, getPatientLedger, PAYMENT_METHODS } from "@/lib/billing";

export default async function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "patients.view")) redirect("/dashboard");

  const { id } = await params;
  const patient = await prisma.patient.findUnique({ where: { id } });
  if (!patient || patient.deletedAt) notFound();

  const canEditFull = hasPermission(user.role, "patients.edit");
  const canEditClinical =
    hasPermission(user.role, "patients.editClinicalFields") &&
    (user.role !== "PHYSIO" || patient.assignedPhysioId === user.id);

  const physios = canEditFull
    ? await prisma.user.findMany({ where: { role: { in: [...CLINICIAN_ROLES] }, active: true }, orderBy: { name: "asc" } })
    : [];

  const canScheduleVisits = hasPermission(user.role, "visits.manage");
  const visits = hasPermission(user.role, "visits.view")
    ? await prisma.visit.findMany({
        where: {
          patientId: patient.id,
          deletedAt: null,
        },
        orderBy: { visitNumber: "desc" },
        include: { physio: true },
      })
    : [];

  // Current (head) note per visit, only for roles allowed to read clinical notes.
  const headNotes = hasPermission(user.role, "clinicalNotes.view")
    ? await prisma.clinicalNote.findMany({
        where: { visitId: { in: visits.map((v) => v.id) }, supersededBy: null },
      })
    : [];
  const noteByVisit = new Map(headNotes.map((n) => [n.visitId, n]));
  const timeline = visits.filter((v) => noteByVisit.has(v.id));

  const canSeeMoney = hasPermission(user.role, "payments.view");
  const [balance, ledger] = canSeeMoney
    ? await Promise.all([getPatientBalance(patient.id), getPatientLedger(patient.id)])
    : [null, []];
  const moneyStatus = balance ? balanceStatus(balance.balance) : null;

  const assignedName = patient.assignedPhysioId
    ? ((await prisma.user.findUnique({ where: { id: patient.assignedPhysioId }, select: { name: true } }))?.name ?? null)
    : null;
  // New patients with nothing clinical recorded yet open straight into the form.
  const hasClinicalInfo = Boolean(
    patient.presentComplaint ||
      patient.diagnosis ||
      patient.assessment ||
      patient.investigation ||
      patient.medicalHistorySummary ||
      patient.exercises ||
      patient.suggestions ||
      patient.modalities.length
  );

  return (
    <AppShell user={user}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">{patient.fullName}</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            {patient.patientNumber}
            {patient.dob && ` · ${ageFrom(patient.dob)} yrs (DOB ${patient.dob.toLocaleDateString("en-PK", { timeZone: "UTC" })})`}
            {patient.gender && ` · ${patient.gender}`}
            {patient.phone && (
              <>
                {" · "}
                <a href={`tel:${patient.phone}`} className="underline">
                  {patient.phone}
                </a>
              </>
            )}
          </p>
          {moneyStatus && moneyStatus.tone !== "settled" && (
            <a
              href="#payments"
              className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${MONEY_TONE[moneyStatus.tone]}`}
            >
              {moneyStatus.label}
            </a>
          )}
        </div>
        {canScheduleVisits && (
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission(user.role, "visits.checkInOut") && (
              <form action={startVisitNowAction.bind(null, patient.id)}>
                <SubmissionKeyInput value={newSubmissionKey()} />
                <button
                  type="submit"
                  className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  Start visit now
                </button>
              </form>
            )}
            <Link
              href={`/visits/new?patientId=${patient.id}`}
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              Book for later
            </Link>
          </div>
        )}
      </div>

      {/* Read-only summary first; empty fields are hidden to keep it short on phones. */}
      <dl className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <ReadOnlyField label="Present complaint" value={patient.presentComplaint} className="sm:col-span-2" always />
        <ReadOnlyField label="Diagnosis" value={patient.diagnosis} always />
        <ReadOnlyField label="Investigation" value={patient.investigation} />
        <ReadOnlyField label="Assessment" value={patient.assessment} className="sm:col-span-2" />
        <ReadOnlyField label="Medical history" value={patient.medicalHistorySummary} className="sm:col-span-2" />
        {(patient.modalities.length > 0 || patient.exercises) && (
          <div className="space-y-3 border-l-2 border-zinc-200 pl-4 dark:border-zinc-700 sm:col-span-2">
            <p className="font-semibold text-zinc-900 dark:text-zinc-50">Treatment plan</p>
            <ReadOnlyField label="Modalities" value={patient.modalities.length ? patient.modalities.join(", ") : null} />
            <ReadOnlyField label="Exercises" value={patient.exercises} />
          </div>
        )}
        <ReadOnlyField label="Suggestions (things to avoid)" value={patient.suggestions} className="sm:col-span-2" />
        <ReadOnlyField label="Assigned clinician" value={assignedName} />
        <ReadOnlyField label="Referring doctor" value={patient.referringDoctor} />
        <ReadOnlyField label="Emergency contact" value={[patient.emergencyContactName, patient.emergencyContactPhone].filter(Boolean).join(" · ") || null} />
        <ReadOnlyField label="Address" value={patient.address} />
      </dl>

      {(canEditFull || canEditClinical) && (
        <details
          className="mt-5 rounded-lg border border-zinc-200 dark:border-zinc-800"
          open={!hasClinicalInfo}
        >
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Edit details
          </summary>
          <div className="border-t border-zinc-200 px-4 pb-4 dark:border-zinc-800">
            {canEditFull ? (
              <PatientForm
                action={updatePatientAction.bind(null, patient.id)}
                patient={patient}
                physios={physios}
                submitLabel="Save changes"
              />
            ) : (
              <ClinicalFieldsForm
                action={updatePatientClinicalFieldsAction.bind(null, patient.id)}
                patient={patient}
              />
            )}
          </div>
        </details>
      )}

      {visits.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Visit history</h2>
          {/* Most recent 5 first; long-term patients can have dozens of sessions. */}
          <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
            {visits.slice(0, 5).map((visit) => (
              <li key={visit.id}>
                <Link href={`/visits/${visit.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900">
                  <span className="min-w-0">
                    <span className="font-medium underline">Visit #{visit.visitNumber}</span>{" "}
                    <span className="text-zinc-500">
                      · {visit.scheduledAt.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                      {visit.physio?.name ?? "unassigned"}
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs text-zinc-500">
                    {visit.status.replaceAll("_", " ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {visits.length > 5 && (
            <details className="mt-2">
              <summary className="cursor-pointer py-1 text-sm text-zinc-600 underline dark:text-zinc-400">
                Show all {visits.length} visits
              </summary>
              <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
                {visits.slice(5).map((visit) => (
              <li key={visit.id}>
                <Link href={`/visits/${visit.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900">
                  <span className="min-w-0">
                    <span className="font-medium underline">Visit #{visit.visitNumber}</span>{" "}
                    <span className="text-zinc-500">
                      · {visit.scheduledAt.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                      {visit.physio?.name ?? "unassigned"}
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs text-zinc-500">
                    {visit.status.replaceAll("_", " ")}
                  </span>
                </Link>
              </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {timeline.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Treatment timeline</h2>
          <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
                <tr>
                  <th className="px-4 py-2">Visit</th>
                  <th className="px-4 py-2">Pain</th>
                  <th className="px-4 py-2">Modalities</th>
                </tr>
              </thead>
              <tbody>
                {timeline.map((visit) => {
                  const note = noteByVisit.get(visit.id)!;
                  return (
                    <tr key={visit.id} className="border-t border-zinc-200 dark:border-zinc-800">
                      <td className="px-4 py-2">
                        <Link href={`/visits/${visit.id}`} className="underline">
                          #{visit.visitNumber}
                        </Link>{" "}
                        <span className="text-zinc-500">{visit.scheduledAt.toLocaleDateString("en-PK")}</span>
                      </td>
                      <td className="px-4 py-2">
                        {note.painScoreBefore ?? "—"} → {note.painScoreAfter ?? "—"}
                      </td>
                      <td className="px-4 py-2">{modalitiesLabel(note.modalities) || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {canSeeMoney && balance && moneyStatus && (
        <section id="payments" className="mt-8 scroll-mt-6">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Payments</h2>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`rounded-lg border p-4 sm:col-span-1 ${MONEY_TONE[moneyStatus.tone]}`}>
              <p className="text-xs font-medium uppercase tracking-wide opacity-80">Now</p>
              <p className="mt-1 text-lg font-semibold">{moneyStatus.label}</p>
            </div>
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Total charged</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(balance.charged)}</p>
            </div>
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Total paid</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(balance.paid)}</p>
            </div>
          </div>

          {hasPermission(user.role, "payments.record") && (
            <details className="mt-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <summary className="cursor-pointer text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Record an advance or payment
              </summary>
              <div className="mt-4">
                <RecordPaymentForm
                  action={recordPaymentAction.bind(null, patient.id)}
                  methods={PAYMENT_METHODS}
                  balance={balance.balance.toNumber()}
                  submissionKey={newSubmissionKey()}
                />
              </div>
            </details>
          )}

          {ledger.length > 0 ? (
            <>
            {/* Phones: one line per entry, amount and running balance on the right. */}
            <ul className="mt-4 divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm sm:hidden dark:divide-zinc-800 dark:border-zinc-800">
              {[...ledger].reverse().map((row) => {
                const st = balanceStatus(row.runningBalance);
                return (
                  <li key={`m-${row.kind}-${row.id}`} className="flex items-start justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block">{row.description}</span>
                      <span className="block text-xs text-zinc-500">
                        {row.date.toLocaleDateString("en-PK", { day: "numeric", month: "short" })} · {row.enteredBy}
                        {!editBlocker(user, row) && (
                          <>
                            {" · "}
                            <Link href={`/billing/${row.kind}/${row.id}`} className="underline">
                              Edit
                            </Link>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold tabular-nums">
                        {row.kind === "charge" ? formatMoney(row.amount) : `− ${formatMoney(row.amount.abs())}`}
                      </span>
                      <span className={`block text-xs ${LEDGER_TONE[st.tone]}`}>
                        {st.tone === "due" ? `${formatMoney(row.runningBalance)} due` : st.tone === "advance" ? `${formatMoney(row.runningBalance.abs())} adv.` : "Settled"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 hidden overflow-x-auto rounded-lg border border-zinc-200 sm:block dark:border-zinc-800">
              <table className="w-full text-sm">
                <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
                  <tr>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Details</th>
                    <th className="px-4 py-2 text-right">Charged</th>
                    <th className="px-4 py-2 text-right">Paid</th>
                    <th className="px-4 py-2 text-right">Balance</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {[...ledger].reverse().map((row) => {
                    const st = balanceStatus(row.runningBalance);
                    return (
                      <tr key={`${row.kind}-${row.id}`} className="border-t border-zinc-200 dark:border-zinc-800">
                        <td className="whitespace-nowrap px-4 py-2 text-zinc-500">
                          {row.date.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className="px-4 py-2">
                          {row.description} <span className="text-zinc-500">· {row.enteredBy}</span>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {row.kind === "charge" ? formatMoney(row.amount) : ""}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {row.kind === "payment" ? formatMoney(row.amount.abs()) : ""}
                        </td>
                        <td className={`whitespace-nowrap px-4 py-2 text-right text-xs ${LEDGER_TONE[st.tone]}`}>
                          {st.tone === "due" ? `${formatMoney(row.runningBalance)} due` : st.tone === "advance" ? `${formatMoney(row.runningBalance.abs())} advance` : "Settled"}
                        </td>
                        <td className="px-4 py-2 text-right">
                          {!editBlocker(user, row) && (
                            <Link href={`/billing/${row.kind}/${row.id}`} className="text-zinc-500 underline">
                              Edit
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">No charges or payments yet.</p>
          )}
        </section>
      )}
    </AppShell>
  );
}

function ReadOnlyField({
  label,
  value,
  className,
  always = false,
}: {
  label: string;
  value: string | null;
  className?: string;
  /** Show "—" when empty instead of hiding the field. */
  always?: boolean;
}) {
  if (!value && !always) return null;
  return (
    <div className={className}>
      <dt className="font-medium text-zinc-500">{label}</dt>
      <dd className="whitespace-pre-wrap text-zinc-900 dark:text-zinc-50">{value ?? "—"}</dd>
    </div>
  );
}

/** Whole years between DOB and today. DOB is stored as a UTC date. */
function ageFrom(dob: Date): number {
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

const MONEY_TONE = {
  due: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100",
  advance: "border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-100",
  settled: "border-zinc-200 text-zinc-900 dark:border-zinc-800 dark:text-zinc-100",
} as const;

const LEDGER_TONE = {
  due: "text-amber-700 dark:text-amber-400",
  advance: "text-green-700 dark:text-green-400",
  settled: "text-zinc-500",
} as const;
