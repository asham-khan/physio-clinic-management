import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { balanceStatus, getBalances } from "@/lib/billing";

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "patients.view")) redirect("/dashboard");

  const { q } = await searchParams;
  const query = q?.trim();

  const patients = await prisma.patient.findMany({
    where: {
      deletedAt: null,
      ...(query
        ? {
            OR: [
              { fullName: { contains: query, mode: "insensitive" } },
              { patientNumber: { contains: query, mode: "insensitive" } },
              { phone: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { assignedPhysio: true },
  });

  const canSeeMoney = hasPermission(user.role, "payments.view");
  const balances = canSeeMoney ? await getBalances(patients.map((p) => p.id)) : new Map();

  return (
    <AppShell user={user}>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">Patients</h1>
        {hasPermission(user.role, "patients.create") && (
          <Link
            href="/patients/new"
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Register patient
          </Link>
        )}
      </div>

      <form className="mt-4" action="/patients">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search by name, patient number, or phone"
          className="w-full max-w-md rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
      </form>

      {/* Phones: compact cards with the balance visible. */}
      <ul className="mt-4 divide-y divide-zinc-200 rounded-lg border border-zinc-200 sm:hidden dark:divide-zinc-800 dark:border-zinc-800">
        {patients.map((patient) => (
          <li key={patient.id}>
            <Link href={`/patients/${patient.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium text-zinc-900 dark:text-zinc-50">
                  {patient.fullName}
                  {patient.isTestRecord && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                      TEST
                    </span>
                  )}
                </span>
                <span className="block truncate text-sm text-zinc-500">
                  {patient.patientNumber}
                  {patient.phone && ` · ${patient.phone}`}
                  {patient.assignedPhysio && ` · ${patient.assignedPhysio.name}`}
                </span>
              </span>
              {canSeeMoney && (
                <span className="shrink-0 text-sm">
                  <BalanceCell value={balances.get(patient.id)} />
                </span>
              )}
            </Link>
          </li>
        ))}
        {patients.length === 0 && <li className="px-4 py-8 text-center text-sm text-zinc-500">No patients found.</li>}
      </ul>

      <div className="mt-4 hidden overflow-x-auto rounded-lg border border-zinc-200 sm:block dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-2">Patient #</th>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Phone</th>
              <th className="px-4 py-2">Clinician</th>
              <th className="px-4 py-2">Registered</th>
              {canSeeMoney && <th className="px-4 py-2 text-right">Balance</th>}
            </tr>
          </thead>
          <tbody>
            {patients.map((patient) => (
              <tr
                key={patient.id}
                className="border-t border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <td className="px-4 py-2">
                  <Link href={`/patients/${patient.id}`} className="font-medium text-zinc-900 dark:text-zinc-50">
                    {patient.patientNumber}
                  </Link>
                  {patient.isTestRecord && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                      TEST
                    </span>
                  )}
                </td>
                <td className="px-4 py-2">{patient.fullName}</td>
                <td className="px-4 py-2">{patient.phone ?? "—"}</td>
                <td className="px-4 py-2">{patient.assignedPhysio?.name ?? "—"}</td>
                <td className="px-4 py-2">{patient.registrationDate.toLocaleDateString("en-PK")}</td>
                {canSeeMoney && (
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <BalanceCell value={balances.get(patient.id)} />
                  </td>
                )}
              </tr>
            ))}
            {patients.length === 0 && (
              <tr>
                <td colSpan={canSeeMoney ? 6 : 5} className="px-4 py-8 text-center text-zinc-500">
                  No patients found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

function BalanceCell({ value }: { value?: Prisma.Decimal }) {
  if (!value || value.isZero()) return <span className="text-zinc-400">—</span>;
  const st = balanceStatus(value);
  return (
    <span className={st.tone === "due" ? "text-amber-700 dark:text-amber-400" : "text-green-700 dark:text-green-400"}>
      {st.label.replace("Balance due ", "Due ").replace("Advance left ", "Advance ")}
    </span>
  );
}
