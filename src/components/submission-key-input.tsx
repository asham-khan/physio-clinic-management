// Hidden one-time key that lets the server recognise a retried submission
// (see src/lib/submission.ts). Plain markup, usable from server or client.
export const SUBMISSION_FIELD = "_submissionKey";

export function SubmissionKeyInput({ value }: { value?: string }) {
  if (!value) return null;
  return <input type="hidden" name={SUBMISSION_FIELD} value={value} readOnly />;
}
