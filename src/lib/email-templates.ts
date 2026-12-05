import { z } from "zod";
export const templateVariables = [
  "app_name",
  "email",
  "verification_url",
  "testing_url",
  "withdrawal_url",
] as const;
export const templateInput = z
  .object({
    app_id: z.uuid(),
    kind: z.enum(["verification", "invitation"]),
    subject: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine((v) => !/[\r\n]/.test(v), "Subject must be one line."),
    body: z.string().trim().min(1).max(10000),
  })
  .superRefine((value, ctx) => {
    const variables = [
      ...`${value.subject}\n${value.body}`.matchAll(/{{\s*([^{}]+?)\s*}}/g),
    ].map((m) => m[1]);
    if (
      variables.some(
        (v) =>
          !templateVariables.includes(v as (typeof templateVariables)[number]),
      )
    )
      ctx.addIssue({
        code: "custom",
        message: "Unsupported template variable.",
      });
    if (!/{{\s*withdrawal_url\s*}}/.test(value.body))
      ctx.addIssue({
        code: "custom",
        message: "Include {{withdrawal_url}} in the email body.",
      });
    const required =
      value.kind === "verification" ? "verification_url" : "testing_url";
    if (!new RegExp("{{\\s*" + required + "\\s*}}").test(value.body))
      ctx.addIssue({
        code: "custom",
        message: `Include {{${required}}} in the email body.`,
      });
  });
export const defaultTemplates = {
  verification: {
    subject: "Confirm your {{app_name}} registration",
    body: "Thanks for your interest in {{app_name}}.\n\nConfirm your email within 24 hours:\n{{verification_url}}\n\nWithdraw your registration:\n{{withdrawal_url}}\n\nFor help, reply to this email.",
  },
  invitation: {
    subject: "Your {{app_name}} invitation",
    body: "You are invited to test {{app_name}}!\n\nSign in to Google Play with {{email}}, join the test, then install the app:\n{{testing_url}}\n\nWithdraw from testing:\n{{withdrawal_url}}\n\nReply to this email with your feedback.",
  },
};
export function renderTemplate(
  template: string,
  values: Record<string, string>,
) {
  return template.replace(
    /{{\s*([^{}]+?)\s*}}/g,
    (_, key: string) => values[key] ?? "",
  );
}
