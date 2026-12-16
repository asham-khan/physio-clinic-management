import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission, isClinician } from "@/lib/permissions";
import { AppShell } from "@/components/app-shell";
import { formatMoney } from "@/lib/billing";
import {
  monthRange,
  moneySummary,
  outstanding,
  scopeFor,
  todayRange,
  todayVisitCounts,
  visitsMissingCharges,
  visitsMissingNotes,
} from "@/lib/reports";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const scope = scopeFor(user);
  const clinicWide = scope.kind === "clinic";
  const canNotes = hasPermission(user.role, "clinicalNotes.view");
  const canMoney = hasPermission(user.role, "payments.view");
  const canReports = hasPermission(user.role, "reports.ownPatients");
  // Receptionist/Assistant: today's visit counts for the whole clinic only.
  const visitScope = clinicWide || !isClinician(user.role) ? ({ kind: "clinic" } as const) : scope;

  const [counts, missingNotes, missingCharges, today, month, dues] = await Promise.all([
    todayVisitCounts(visitScope),
    canNotes ? visitsMissingNotes(scope) : Promise.resolve([]),
    canMoney && canReports ? visitsMissingCharges(scope) : Promise.resolve([]),
    canReports ? moneySummary(todayRange(), scope) : Promise.resolve(null),
    canReports ? moneySummary(monthRange(), scope) : Promise.resolve(null),
    clinicWide ? outstanding() : Promise.resolve(null),
  ]);

  const mine = !clinicWide && isClinician(user.role);

  return (
    <AppShell user={user}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Welcome, {user.name}</h1>
        <p className="text-sm text-zinc-500">
          {new Date().toLocaleDateString("en-PK", { weekday: "long", day: "numeric", month: "long" })}
        </p>
      </div>

      <section className="mt-6">
        <SectionTitle>{mine ? "My visits today" : "Visits today"}</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Booked" value={counts.booked} />
          <Stat label="In clinic now" value={counts.inClinic} />
          <Stat label="Done" value={counts.done} />
          <Stat label="No-show / cancelled" value={counts.missed} muted />
        </div>
        <Link href="/visits" className="mt-2 inline-block text-sm text-zinc-500 underline">
          Open today&apos;s visits
        </Link>
      </section>

      {today && month && (
        <section className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <SectionTitle>{mine ? "My money" : "Clinic money"}</SectionTitle>
            <Link href="/reports" className="text-sm text-zinc-500 underline">
              Full report &amp; Excel download
            </Link>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MoneyCard title="Today" s={today} mine={mine} />
            <MoneyCard title="This month" s={month} mine={mine} />
          </div>
          {dues && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Link
                href="/reports#dues"
                className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
              >
                <p className="text-xs font-medium uppercase tracking-wide opacity-80">Owed to the clinic</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(dues.dues)}</p>
                <p className="text-sm opacity-80">
                  {dues.owing.length} patient{dues.owing.length === 1 ? "" : "s"} with a balance due
                </p>
              </Link>
              <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Advances held</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(dues.advances)}</p>
                <p className="text-sm text-zinc-500">Paid in advance, not yet used</p>
              </div>
            </div>
          )}
        </section>
      )}

      {(missingNotes.length > 0 || missingCharges.length > 0) && (
        <section className="mt-8">
          <SectionTitle>Needs attention (last 14 days)</SectionTitle>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {missingNotes.length > 0 && (
              <AttentionList
                title={`${missingNotes.length} visit${missingNotes.length === 1 ? "" : "s"} without a note`}
                visits={missingNotes}
                showClinician={!mine}
                hrefSuffix=""
              />
            )}
            {missingCharges.length > 0 && (
              <AttentionList
                title={`${missingCharges.length} visit${missingCharges.length === 1 ? "" : "s"} without a charge`}
                visits={missingCharges}
                showClinician={!mine}
                hrefSuffix="#payment"
              />
            )}
          </div>
        </section>
      )}
    </AppShell>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">{children}</h2>;
}

function Stat({ label, value, muted }: { label: string; value: number; muted?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${muted ? "text-zinc-400" : "text-zinc-900 dark:text-zinc-50"}`}>
        {value}
      </p>
    </div>
  );
}

function MoneyCard({
  title,
  s,
  mine,
}: {
  title: string;
  s: Awaited<ReturnType<typeof moneySummary>>;
  mine: boolean;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatMoney(s.collected)}</p>
      <p className="text-sm text-zinc-500">
        {mine ? "collected by you" : "collected"} · Cash {formatMoney(s.cash)} · Bank {formatMoney(s.bank)}
      </p>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        {s.sessions} session{s.sessions === 1 ? "" : "s"} · {formatMoney(s.charged)} charged
      </p>
    </div>
  );
}

function AttentionList({
  title,
  visits,
  showClinician,
  hrefSuffix,
}: {
  title: string;
  visits: { id: string; visitNumber: number; scheduledAt: Date; patient: { fullName: string }; physio: { name: string } | null }[];
  showClinician: boolean;
  hrefSuffix: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800">
      <p className="border-b border-zinc-200 px-4 py-2 text-sm font-medium text-amber-700 dark:border-zinc-800 dark:text-amber-400">
        {title}
      </p>
      <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
        {visits.map((v) => (
          <li key={v.id}>
            <Link
              href={`/visits/${v.id}${hrefSuffix}`}
              className="flex justify-between gap-2 px-4 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              <span>
                {v.patient.fullName} <span className="text-zinc-500">#{v.visitNumber}</span>
                {showClinician && v.physio && <span className="text-zinc-500"> · {v.physio.name}</span>}
              </span>
              <span className="text-zinc-500">
                {v.scheduledAt.toLocaleDateString("en-PK", { day: "numeric", month: "short" })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
