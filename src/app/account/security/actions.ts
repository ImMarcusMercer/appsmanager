"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { identity, session } from "@/lib/supabase";
import { guardSubmission } from "@/lib/security";
import { localMode } from "@/lib/local-database";
export type MfaState = {
  message: string;
  factorId?: string;
  qr?: string;
  secret?: string;
};
export async function beginMfa(
  _state: MfaState,
  form: FormData,
): Promise<MfaState> {
  const user = await identity();
  if (!user || user.role !== "admin" || localMode())
    return { message: "Access denied." };
  try {
    await guardSubmission(
      String(form.get("cf-turnstile-response") ?? ""),
      "mfa",
      user.id,
    );
  } catch {
    return { message: "Complete the security check or try again shortly." };
  }
  const client = await session();
  const { data: factors, error } = await client.auth.mfa.listFactors();
  if (error) return { message: "Unable to load authenticators." };
  const verified = factors.totp.find(
    (f: { id: string; status: string }) => f.status === "verified",
  );
  if (verified)
    return {
      message: "Enter the code from your authenticator.",
      factorId: verified.id,
    };
  // Remove only this user's abandoned, unverified enrollments before starting a new one.
  for (const factor of factors.all.filter(
    (f: { factor_type: string; status: string }) =>
      f.factor_type === "totp" && f.status === "unverified",
  )) {
    const removed = await client.auth.mfa.unenroll({ factorId: factor.id });
    if (removed.error) return { message: "Unable to restart setup." };
  }
  const { data, error: enrollError } = await client.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "FIND Admin",
  });
  if (enrollError)
    return {
      message:
        "Unable to set up an authenticator. Check Supabase MFA settings.",
    };
  return {
    message: "Scan this QR code with your authenticator, then enter its code.",
    factorId: data.id,
    qr: data.totp.qr_code,
    secret: data.totp.secret,
  };
}
export async function verifyMfa(_state: { message: string }, form: FormData) {
  const user = await identity();
  if (!user || user.role !== "admin" || localMode())
    return { message: "Access denied." };
  const input = z
    .object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) })
    .safeParse({ factorId: form.get("factorId"), code: form.get("code") });
  if (!input.success)
    return { message: "Enter a six-digit authenticator code." };
  try {
    await guardSubmission(
      String(form.get("cf-turnstile-response") ?? ""),
      "mfa",
      user.id,
    );
  } catch {
    return { message: "Complete the security check or try again shortly." };
  }
  const client = await session();
  const { data: factors, error } = await client.auth.mfa.listFactors();
  if (
    error ||
    !factors.all.some(
      (f: { id: string; factor_type: string }) =>
        f.id === input.data.factorId && f.factor_type === "totp",
    )
  )
    return { message: "Authenticator not found." };
  const result = await client.auth.mfa.challengeAndVerify(input.data);
  if (result.error)
    return { message: "Unable to verify. Check the code and try again." };
  redirect("/admin");
}
