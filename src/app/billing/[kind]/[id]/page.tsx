import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { EditEntryForm, RemoveEntryForm } from "@/components/billing-forms";
import { editBlocker, formatMoney, methodLabel, needsReason, PAYMENT_METHODS } from "@/lib/billing";
import { removeEntryAction, updateChargeAction, updatePaymentAction } from "../../actions";

export default async function EditMoneyEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.role, "payments.view")) redirect("/dashboard");

  const { kind, id } = await params;
  const { from } = await searchParams;
  if (kind !== "charge" && kind !== "payment") notFound();

  const entry =
    kind === "charge"
      ? await prisma.visitCharge.findUnique({ where: { id }, include: { visit: true, patient: true, createdBy: true } })
      : await prisma.payment.findUnique({ where: { id }, include: { visit: true, patient: true, createdBy: true } });
  if (!entry) notFound();

  const returnTo =
    from === "visit" && entry.visit ? `/visits/${entry.visit.id}` : `/patients/${entry.patientId}`;
  const blocked = editBlocker(user, entry);
  const reasonRequired = needsReason(user, entry);
  const payment = kind === "payment" && "method" in entry ? entry : null;

  return (
    <AppShell user={user}>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        Correct {kind === "charge" ? "session charge" : "payment"}
      </h1>
      <p className="mt-1 text-sm text-zinc-500">
        <Link href={`/patients/${entry.patientId}`} className="underline">
          {entry.patient.fullName}
        </Link>
        {entry.visit && <> · Session #{entry.visit.visitNumber}</>} · {formatMoney(entry.amount)}
        {payment && <> · {methodLabel(payment.method)}</>} · entered by {entry.createdBy.name},{" "}
        {entry.createdAt.toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
      </p>

      {blocked ? (
        <div className="mt-6 space-y-3">
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {blocked}
          </p>
          <Link href={returnTo} className="text-sm underline">
            Go back
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-10 sm:grid-cols-2">
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Change it</h2>
            <EditEntryForm
              action={kind === "charge" ? updateChargeAction.bind(null, id) : updatePaymentAction.bind(null, id)}
              kind={kind}
              methods={PAYMENT_METHODS}
              amount={entry.amount.toString()}
              method={payment?.method}
              notes={payment?.notes}
              reasonRequired={reasonRequired}
              returnTo={returnTo}
            />
          </section>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Entered by mistake?</h2>
            <RemoveEntryForm
              action={removeEntryAction.bind(null, kind, id)}
              reasonRequired={reasonRequired}
              returnTo={returnTo}
            />
          </section>
        </div>
      )}
    </AppShell>
  );
}
