import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { AppShell } from "@/components/app-shell";
import { formatMoney, methodLabel } from "@/lib/billing";
import {
  moneySummary,
  outstanding,
  paymentsInRange,
  perClinician,
  PRESETS,
  presetRange,
  rangeFromParams,
  scopeFor,
} from "@/lib/reports";

const field =
  "rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; preset?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "reports.ownPatients")) redirect("/dashboard");

  const { from, to, preset } = await searchParams;
  const range = (preset && presetRange(preset)) || rangeFromParams(from, to);
  const scope = scopeFor(user);
  const clinic = scope.kind === "clinic";

  const [summary, clinicians, dues, payments] = await Promise.all([
    moneySummary(range, scope),
    clinic ? perClinician(range) : Promise.resolve([]),
    clinic ? outstanding() : Promise.resolve(null),
    paymentsInRange(range, scope),
  ]);

  const label =
    range.fromISO === range.toISO ? fmtDate(range.fromISO) : `${fmtDate(range.fromISO)} – ${fmtDate(range.toISO)}`;

  return (
    <AppShell user={user}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">{clinic ? "Reports" : "My report"}</h1>
        {/* Plain <a>: route handlers are downloads, not client navigations. */}
        <a
          href={`/reports/export?from=${range.fromISO}&to=${range.toISO}`}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Download Excel
        </a>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <nav className="flex flex-wrap gap-2 text-sm" aria-label="Quick ranges">
          {PRESETS.map((p) => {
            const r = presetRange(p.key)!;
            const active = r.fromISO === range.fromISO && r.toISO === range.toISO;
            return (
              <Link
                key={p.key}
                href={`/reports?preset=${p.key}`}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 ${active ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900" : "border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"}`}
              >
                {p.label}
              </Link>
            );
          })}
        </nav>
        <form action="/reports" className="flex flex-wrap items-end gap-2">
          <label className="text-sm text-zinc-600 dark:text-zinc-400">
            From
            <input type="date" name="from" defaultValue={range.fromISO} className={`${field} ml-2`} />
          </label>
          <label className="text-sm text-zinc-600 dark:text-zinc-400">
            To
            <input type="date" name="to" defaultValue={range.toISO} className={`${field} ml-2`} />
          </label>
          <button
            type="submit"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            Show
          </button>
        </form>
      </div>

      <p className="mt-4 text-sm text-zinc-500">
        {label}
        {!clinic && " · your sessions and the payments you recorded"} · test records excluded
      </p>

      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card label="Collected" value={formatMoney(summary.collected)} strong />
        <Card label="Cash" value={formatMoney(summary.cash)} />
        <Card label="Bank transfer" value={formatMoney(summary.bank)} />
        <Card label="Charged" value={formatMoney(summary.charged)} />
        <Card label="Sessions" value={String(summary.sessions)} />
        <Card label="Payments" value={String(summary.paymentsCount)} />
        {clinic && <Card label="New patients" value={String(summary.newPatients)} />}
      </div>

      {clinic && clinicians.length > 0 && (
        <section className="mt-8">
          <Title>By clinician</Title>
          <MobileList>
            {clinicians.map((c) => (
              <li key={c.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block font-medium">{c.name}</span>
                    <span className="block text-sm text-zinc-500">
                      {c.sessions} session{c.sessions === 1 ? "" : "s"} · charged {formatMoney(c.charged)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block tabular-nums font-semibold">{formatMoney(c.collected)}</span>
                    <span className="block text-xs text-zinc-500">collected</span>
                  </span>
                </div>
              </li>
            ))}
          </MobileList>
          <Table head={["Clinician", "Sessions", "Charged", "Collected"]} numericFrom={1}>
            {clinicians.map((c) => (
              <tr key={c.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-4 py-2">{c.name}</td>
                <td className="px-4 py-2 text-right tabular-nums">{c.sessions}</td>
                <td className="px-4 py-2 text-right tabular-nums">{formatMoney(c.charged)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{formatMoney(c.collected)}</td>
              </tr>
            ))}
          </Table>
          <p className="mt-1 text-xs text-zinc-500">
            Charged = charges on that clinician&apos;s sessions. Collected = payments they recorded.
          </p>
        </section>
      )}

      {dues && (
        <section id="dues" className="mt-8 scroll-mt-6">
          <Title>
            Owed to the clinic now: {formatMoney(dues.dues)}{" "}
            <span className="font-normal text-zinc-500">· advances held {formatMoney(dues.advances)}</span>
          </Title>
          {dues.owing.length === 0 ? (
            <p className="mt-2 text-sm text-zinc-500">No patient owes anything.</p>
          ) : (
            <>
            <MobileList>
              {dues.owing.map((d) => (
                <li key={d.id}>
                  <Link href={`/patients/${d.id}#payments`} className="flex items-baseline justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{d.fullName}</span>
                      <span className="block text-sm text-zinc-500">
                        {d.patientNumber}
                        {d.phone && ` · ${d.phone}`}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {formatMoney(d.balance)}
                    </span>
                  </Link>
                </li>
              ))}
            </MobileList>
            <Table head={["Patient", "Phone", "Balance due"]} numericFrom={2}>
              {dues.owing.map((d) => (
                <tr key={d.id} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="px-4 py-2">
                    <Link href={`/patients/${d.id}#payments`} className="font-medium underline">
                      {d.fullName}
                    </Link>{" "}
                    <span className="text-zinc-500">{d.patientNumber}</span>
                  </td>
                  <td className="px-4 py-2">{d.phone ?? "—"}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-amber-700 dark:text-amber-400">
                    {formatMoney(d.balance)}
                  </td>
                </tr>
              ))}
            </Table>
            </>
          )}
        </section>
      )}

      <section className="mt-8">
        <Title>Payments received</Title>
        {payments.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">No payments in this period.</p>
        ) : (
          <>
          <MobileList>
            {payments.map((p) => (
              <li key={p.id}>
                <Link href={`/patients/${p.patientId}#payments`} className="flex items-baseline justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.patient.fullName}</span>
                    <span className="block text-sm text-zinc-500">
                      {p.createdAt.toLocaleDateString("en-PK", { day: "numeric", month: "short" })} · {methodLabel(p.method)}
                      {p.visit ? ` · session #${p.visit.visitNumber}` : " · advance"}
                      {clinic && ` · ${p.createdBy.name}`}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums font-semibold">{formatMoney(p.amount)}</span>
                </Link>
              </li>
            ))}
          </MobileList>
          <Table head={["Date", "Patient", "Details", "Amount"]} numericFrom={3}>
            {payments.map((p) => (
              <tr key={p.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="whitespace-nowrap px-4 py-2 text-zinc-500">
                  {p.createdAt.toLocaleDateString("en-PK", { day: "numeric", month: "short" })}
                </td>
                <td className="px-4 py-2">
                  <Link href={`/patients/${p.patientId}#payments`} className="underline">
                    {p.patient.fullName}
                  </Link>
                </td>
                <td className="px-4 py-2 text-zinc-600 dark:text-zinc-400">
                  {methodLabel(p.method)}
                  {p.visit ? ` · session #${p.visit.visitNumber}` : " · advance/payment"}
                  {clinic && ` · ${p.createdBy.name}`}
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{formatMoney(p.amount)}</td>
              </tr>
            ))}
          </Table>
          </>
        )}
      </section>
    </AppShell>
  );
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

function Title({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">{children}</h2>;
}

function Card({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 tabular-nums ${strong ? "text-2xl font-semibold" : "text-lg font-medium"} text-zinc-900 dark:text-zinc-50`}>
        {value}
      </p>
    </div>
  );
}

function Table({ head, numericFrom, children }: { head: string[]; numericFrom: number; children: React.ReactNode }) {
  return (
    <div className="mt-2 hidden overflow-x-auto rounded-lg border border-zinc-200 sm:block dark:border-zinc-800">
      <table className="w-full text-sm">
        <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`px-4 py-2 ${i >= numericFrom ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Phone layout for the report tables: one row per item, amount on the right. */
function MobileList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="mt-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-zinc-900 sm:hidden dark:divide-zinc-800 dark:border-zinc-800 dark:text-zinc-100">
      {children}
    </ul>
  );
}
