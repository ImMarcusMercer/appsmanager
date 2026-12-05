"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function ProcessJobs() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <div style={{ margin: "18px 0" }}>
      <button
        className="button primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const response = await fetch("/api/admin/process", {
              method: "POST",
            });
            const result = await response.json();
            setMessage(
              result.message ??
                `Processed ${result.sent} messages; ${result.failed} failed; ${result.cancelled} cancelled.`,
            );
            router.refresh();
          } catch {
            setMessage("Unable to process email. Try again later.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Processing…" : "Process email queue"}
      </button>
      <p role="status" className="hint">
        {message}
      </p>
    </div>
  );
}
