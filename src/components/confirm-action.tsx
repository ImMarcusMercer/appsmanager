"use client";
import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
function Commit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="button danger" type="submit" disabled={pending}>
      {pending ? "Working…" : label}
    </button>
  );
}
export function ConfirmAction({
  action,
  fields,
  label,
  message,
}: {
  action: (form: FormData) => void | Promise<void>;
  fields: Record<string, string>;
  label: string;
  message: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <form action={action} onSubmit={() => dialog.current?.close()}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        className="small-button destructive-button"
        type="button"
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog className="confirm-dialog" ref={dialog} aria-label={label}>
        <button
          className="dialog-close"
          type="button"
          aria-label="Close confirmation"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
        <span className="confirm-icon">
          <AlertTriangle size={23} />
        </span>
        <h2>{label}?</h2>
        <p>{message}</p>
        <div className="dialog-actions">
          <button
            type="button"
            className="button secondary"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <Commit label={label} />
        </div>
      </dialog>
    </form>
  );
}
