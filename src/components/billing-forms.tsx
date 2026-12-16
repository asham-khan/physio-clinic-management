"use client";

import { useActionState, useState } from "react";
import { SubmissionKeyInput } from "@/components/submission-key-input";

type Action = (prev: { error?: string } | undefined, formData: FormData) => Promise<{ error?: string } | undefined>;
type Method = { value: string; label: string };

const inputClass =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-base focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900";
const labelClass = "text-sm font-medium text-zinc-700 dark:text-zinc-300";
const buttonClass =
  "rounded-md bg-zinc-900 px-4 py-2 text-base font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";

// Pakistani rupees; keep in sync with formatMoney in src/lib/billing.ts.
const moneyWhole = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 });
const moneyFraction = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", minimumFractionDigits: 2 });
const money = { format: (n: number) => (Number.isInteger(n) ? moneyWhole : moneyFraction).format(n) };

function toNumber(v: string): number {
  const n = Number(v.replace(/^\s*(rs\.?|pkr)/i, "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Balance wording shared by the live preview. Positive = due, negative = advance. */
function describe(balance: number): { text: string; className: string } {
  const rounded = Math.round(balance * 100) / 100;
  if (rounded === 0) return { text: "All settled", className: "text-zinc-700 dark:text-zinc-300" };
  if (rounded > 0) return { text: `Balance due ${money.format(rounded)}`, className: "text-amber-700 dark:text-amber-400" };
  return { text: `Advance left ${money.format(-rounded)}`, className: "text-green-700 dark:text-green-400" };
}

function ErrorText({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
      {error}
    </p>
  );
}

function MethodChoice({ methods, defaultValue, name = "method" }: { methods: Method[]; defaultValue?: string; name?: string }) {
  return (
    <fieldset className="space-y-1">
      <legend className={labelClass}>Paid by</legend>
      <div className="flex flex-wrap gap-4 pt-1">
        {methods.map((m) => (
          <label key={m.value} className="flex items-center gap-2 py-1 text-base text-zinc-800 dark:text-zinc-200">
            <input type="radio" name={name} value={m.value} defaultChecked={m.value === (defaultValue ?? methods[0].value)} className="h-5 w-5" />
            {m.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AmountInput({
  id,
  name,
  label,
  value,
  defaultValue,
  onChange,
  required,
}: {
  id: string;
  name: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-500">Rs</span>
        <input
          id={id}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          required={required}
          placeholder="0"
          value={value}
          defaultValue={defaultValue}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          className={`${inputClass} pl-10`}
        />
      </div>
    </div>
  );
}

/**
 * End-of-session form on the visit page. `priorBalance` is the patient's
 * balance before this session (positive = due, negative = advance).
 */
export function SessionBillingForm({
  action,
  methods,
  priorBalance,
  hasCharge,
  submissionKey,
}: {
  action: Action;
  methods: Method[];
  priorBalance: number;
  hasCharge: boolean;
  submissionKey: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [charge, setCharge] = useState("");
  const [paid, setPaid] = useState("");
  const after = describe(priorBalance + toNumber(charge) - toNumber(paid));
  const before = describe(priorBalance);

  return (
    <form action={formAction} className="space-y-4">
      <SubmissionKeyInput value={submissionKey} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {!hasCharge && (
          <AmountInput id="charge" name="charge" label="Session charge" value={charge} onChange={setCharge} />
        )}
        <AmountInput
          id="paidNow"
          name="paidNow"
          label={hasCharge ? "Another payment now" : "Amount paid now"}
          value={paid}
          onChange={setPaid}
        />
      </div>
      <MethodChoice methods={methods} />
      <p className="text-xs text-zinc-500">
        {hasCharge
          ? "Only fill this in if the patient is paying more now."
          : "Leave “Amount paid now” empty if the patient didn't pay today. Any advance is used automatically."}
      </p>
      <div className="flex flex-col gap-1 rounded-md bg-zinc-50 px-3 py-2 text-sm sm:flex-row sm:flex-wrap sm:gap-x-2 dark:bg-zinc-900">
        <span>
          <span className="text-zinc-500">{hasCharge ? "Now: " : "Before this session: "}</span>
          <span className={before.className}>{before.text}</span>
        </span>
        <span aria-hidden className="hidden text-zinc-400 sm:inline">
          →
        </span>
        <span>
          <span className="text-zinc-500">After saving: </span>
          <strong className={after.className}>{after.text}</strong>
        </span>
      </div>
      <ErrorText error={state?.error} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : "Save payment"}
      </button>
    </form>
  );
}

/** Patient page: record an advance or a payment towards the balance. */
export function RecordPaymentForm({
  action,
  methods,
  balance,
  submissionKey,
}: {
  action: Action;
  methods: Method[];
  balance: number;
  submissionKey: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [amount, setAmount] = useState("");
  const after = describe(balance - toNumber(amount));

  return (
    <form action={formAction} className="space-y-4">
      <SubmissionKeyInput value={submissionKey} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AmountInput id="amount" name="amount" label="Amount received" value={amount} onChange={setAmount} required />
        <div className="space-y-1">
          <label htmlFor="notes" className={labelClass}>
            Note (optional)
          </label>
          <input id="notes" name="notes" maxLength={300} placeholder="e.g. Advance for 10 sessions" className={inputClass} />
        </div>
      </div>
      <MethodChoice methods={methods} />
      {amount && (
        <p className="text-sm">
          <span className="text-zinc-500">After saving: </span>
          <strong className={after.className}>{after.text}</strong>
        </p>
      )}
      <ErrorText error={state?.error} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : "Record payment"}
      </button>
    </form>
  );
}

/** Correct a charge or payment. */
export function EditEntryForm({
  action,
  kind,
  methods,
  amount,
  method,
  notes,
  reasonRequired,
  returnTo,
}: {
  action: Action;
  kind: "charge" | "payment";
  methods: Method[];
  amount: string;
  method?: string;
  notes?: string | null;
  reasonRequired: boolean;
  returnTo: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="returnTo" value={returnTo} />
      <AmountInput id="amount" name="amount" label="Amount" defaultValue={amount} required />
      {kind === "payment" && (
        <>
          <MethodChoice methods={methods} defaultValue={method} />
          <div className="space-y-1">
            <label htmlFor="notes" className={labelClass}>
              Note (optional)
            </label>
            <input id="notes" name="notes" maxLength={300} defaultValue={notes ?? ""} className={inputClass} />
          </div>
        </>
      )}
      <ReasonField required={reasonRequired} />
      <ErrorText error={state?.error} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : "Save correction"}
      </button>
    </form>
  );
}

/** Remove an entry made by mistake. */
export function RemoveEntryForm({
  action,
  reasonRequired,
  returnTo,
}: {
  action: Action;
  reasonRequired: boolean;
  returnTo: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      className="space-y-3"
      onSubmit={(e) => {
        if (!confirm("Remove this entry? It will no longer count towards the balance.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="returnTo" value={returnTo} />
      <ReasonField required={reasonRequired} id="removeReason" />
      <ErrorText error={state?.error} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-red-300 px-4 py-2 text-base font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
      >
        {pending ? "Removing…" : "Remove entry"}
      </button>
    </form>
  );
}

function ReasonField({ required, id = "reason" }: { required: boolean; id?: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={labelClass}>
        Reason {required ? <span className="text-red-600">*</span> : "(optional)"}
      </label>
      <input
        id={id}
        name="reason"
        required={required}
        maxLength={300}
        placeholder="e.g. Typed 8000 instead of 800"
        className={inputClass}
      />
    </div>
  );
}
