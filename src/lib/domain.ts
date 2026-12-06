import { z } from "zod";
export const registrationInput = z.object({
  appId: z.uuid(),
  email: z
    .email()
    .max(254)
    .transform((v) => v.trim().toLowerCase()),
  consent: z.literal(true),
  website: z.string().max(0).optional(),
  captcha: z.string().optional(),
});
export const appInput = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100),
  summary: z.string().trim().min(10).max(180),
  description: z.string().trim().min(20).max(10000),
  category: z.string().trim().min(2).max(60),
  status: z.enum([
    "Coming Soon",
    "Closed Testing",
    "Open Testing",
    "Released",
    "Testing Closed",
  ]),
  published: z.boolean(),
  registration_enabled: z.boolean(),
  package_name: z
    .string()
    .regex(/^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/)
    .or(z.literal("")),
});
export type AppAsset = {
  id: string;
  app_id: string;
  storage_path: string;
  alt_text: string;
  display_order: number;
  kind: "logo" | "preview";
};
export type AppRecord = z.infer<typeof appInput> & {
  id: string;
  created_at?: string;
  images?: AppAsset[];
};
export type RegistrationStatus =
  | "unverified"
  | "pending"
  | "approved"
  | "added"
  | "invited"
  | "rejected"
  | "withdrawn";
export function canTransition(
  from: RegistrationStatus,
  to: RegistrationStatus,
) {
  const allowed: Record<RegistrationStatus, RegistrationStatus[]> = {
    unverified: ["pending", "withdrawn"],
    pending: ["approved", "rejected", "withdrawn"],
    approved: ["added", "rejected", "withdrawn"],
    added: ["invited", "rejected", "withdrawn"],
    invited: ["withdrawn"],
    rejected: ["withdrawn"],
    withdrawn: [],
  };
  return allowed[from].includes(to);
}
export function csvEmails(emails: string[]) {
  // Reject spreadsheet formula prefixes even when a value could be a valid email.
  return emails
    .filter((e) => !/^[=+\-@\t\r]/.test(e))
    .map((e) => '"' + e.replaceAll('"', '""') + '"')
    .join("\r\n");
}
