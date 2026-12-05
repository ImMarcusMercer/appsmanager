"use client";
import { useState } from "react";
import { saveTemplate } from "@/app/actions";
import { renderTemplate } from "@/lib/email-templates";
export function TemplateEditor({
  appId,
  appName,
  kind,
  initial,
}: {
  appId: string;
  appName: string;
  kind: "verification" | "invitation";
  initial: { subject: string; body: string };
}) {
  const [subject, setSubject] = useState(initial.subject),
    [body, setBody] = useState(initial.body);
  const variables = {
    app_name: appName,
    email: "tester@example.com",
    verification_url: "https://example.com/verify",
    testing_url: "https://play.google.com/apps/testing/com.example.app",
    withdrawal_url: "https://example.com/withdraw",
  };
  return (
    <details className="template-section">
      <summary>
        {kind === "verification" ? "Verification email" : "Testing invitation"}
      </summary>
      <form action={saveTemplate} className="form-stack">
        <input type="hidden" name="app_id" value={appId} />
        <input type="hidden" name="kind" value={kind} />
        <label>
          Subject
          <input
            name="subject"
            required
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </label>
        <label>
          Message
          <textarea
            name="body"
            required
            rows={10}
            maxLength={10000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <p className="hint">
          Variables:{" "}
          {
            "{{app_name}}, {{email}}, {{verification_url}}, {{testing_url}}, {{withdrawal_url}}"
          }
        </p>
        <div className="email-preview">
          <strong>{renderTemplate(subject, variables)}</strong>
          <pre>{renderTemplate(body, variables)}</pre>
        </div>
        <button className="button primary">Save template</button>
      </form>
    </details>
  );
}
