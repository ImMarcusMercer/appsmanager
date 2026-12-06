"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { admin, configured, db, session, identity } from "@/lib/supabase";
import { templateInput } from "@/lib/email-templates";
import { localMode } from "@/lib/local-database";
import { deleteImageFile, uploadImage } from "@/lib/images";
import { appInput, registrationInput } from "@/lib/domain";
import {
  guardSubmission,
  hash,
  siteUrl,
  token,
  SubmissionSecurityError,
} from "@/lib/security";
export type FormState = { ok: boolean; message: string };
export async function register(
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  if (!configured())
    return {
      ok: false,
      message:
        "This is a preview. Registration opens when the live database is connected.",
    };
  try {
    const value = registrationInput.parse({
      appId: form.get("appId"),
      email: String(form.get("email") ?? "").trim(),
      consent: form.get("consent") === "on",
      website: form.get("website") ?? undefined,
      captcha: form.get("cf-turnstile-response") ?? undefined,
    });
    if (
      !localMode() &&
      process.env.NODE_ENV === "production" &&
      (!process.env.OPERATOR_NAME ||
        !z.email().safeParse(process.env.PRIVACY_CONTACT_EMAIL).success)
    ) {
      throw new Error("Registration is not open yet.");
    }
    await guardSubmission(
      value.captcha,
      "registration",
      `${value.appId}:${value.email}`,
    );
    const verification = token(),
      withdrawal = token();
    const { error } = await db().rpc("register_tester", {
      p_app: value.appId,
      p_email: value.email,
      p_verify: hash(verification),
      p_withdraw: hash(withdrawal),
      p_payload: {
        verificationUrl: `${siteUrl()}/registration/verify?token=${verification}`,
        withdrawalUrl: `${siteUrl()}/registration/withdraw?token=${withdrawal}`,
      },
    });
    if (error)
      throw new Error(
        "Registration could not be saved. Please try again later.",
      );
    return {
      ok: true,
      message: localMode()
        ? "Registration saved. A verification message is queued for local testing."
        : "Check your inbox to verify your email. An existing verification link remains valid for 24 hours; duplicate requests do not replace it.",
    };
  } catch (e) {
    return {
      ok: false,
      message:
        e instanceof z.ZodError
          ? "Enter a valid email and agree to testing emails."
          : e instanceof Error
            ? e.message
            : "Please try again later.",
    };
  }
}
export async function login(
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  if (!configured())
    return { ok: false, message: "Sign-in is not configured." };
  try {
    await guardSubmission(
      String(form.get("cf-turnstile-response") ?? ""),
      "signin",
      String(form.get("email") ?? "")
        .trim()
        .toLowerCase(),
    );
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof SubmissionSecurityError
          ? error.message
          : "Complete the security check or try again later.",
    };
  }
  const email = z.email().safeParse(form.get("email")),
    password = z.string().min(1).max(256).safeParse(form.get("password"));
  if (!email.success || !password.success)
    return { ok: false, message: "Enter your email and password." };
  const client = await session();
  const { error } = await client.auth.signInWithPassword({
    email: email.data,
    password: password.data,
  });
  if (error)
    return {
      ok: false,
      message: "Unable to sign in. Check your credentials or try again later.",
    };
  const current = await identity();
  redirect(
    current?.role === "admin"
      ? current.adminReady
        ? "/admin"
        : "/account/security"
      : "/account",
  );
}
export async function signup(
  _previous: FormState,
  form: FormData,
): Promise<FormState> {
  if (!configured())
    return { ok: false, message: "Sign-up is not configured." };
  const value = z
    .object({
      email: z.email().transform((v) => v.toLowerCase()),
      password: z.string().min(10).max(256),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm)
    .safeParse({
      email: String(form.get("email") ?? "").trim(),
      password: form.get("password"),
      confirm: form.get("confirm"),
    });
  if (!value.success)
    return {
      ok: false,
      message:
        "Enter a valid email and matching passwords of at least 10 characters.",
    };
  try {
    await guardSubmission(
      String(form.get("cf-turnstile-response") ?? ""),
      "signup",
      value.data.email,
    );
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof SubmissionSecurityError
          ? error.message
          : "Complete the security check or try again later.",
    };
  }
  const { data, error } = await (
    await session()
  ).auth.signUp({
    email: value.data.email,
    password: value.data.password,
    options: { emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  if (error)
    return {
      ok: false,
      message: "Unable to create account. Try signing in or try again later.",
    };
  if (data.session) redirect("/account");
  return {
    ok: true,
    message: "Check your email to confirm your account, then sign in.",
  };
}
export async function logout() {
  await (await session()).auth.signOut();
  redirect("/");
}
export async function transition(form: FormData) {
  const user = await admin();
  const id = z.uuid().parse(form.get("id"));
  const status = z
    .enum(["approved", "rejected", "added", "removal_confirmed"])
    .parse(form.get("status"));
  const withdrawal = token();
  const { error } = await db().rpc("transition_tester_secure", {
    p_id: id,
    p_status: status,
    p_admin: user.id,
    p_withdraw: hash(withdrawal),
    p_url: `${siteUrl()}/registration/withdraw?token=${withdrawal}`,
  });
  const { data: registration } = await db()
    .from("tester_registrations")
    .select("app_id")
    .eq("id", id)
    .single();
  if (error)
    redirect(
      `/admin/apps/${registration?.app_id}/registrations?notice=${encodeURIComponent(error.message)}`,
    );
  revalidatePath("/admin", "layout");
}
export async function saveApp(form: FormData) {
  const user = await admin();
  const name = String(form.get("name") ?? "").trim(),
    description = String(form.get("description") ?? "").trim();
  const result = appInput.safeParse({
    name,
    slug:
      form.get("slug") ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    summary: String(form.get("summary") || description.slice(0, 180)),
    description,
    category: form.get("category") || "Apps",
    status: form.get("status"),
    published: form.get("published") === "on",
    registration_enabled: form.get("registration_enabled") === "on",
    package_name: form.get("package_name") ?? "",
  });
  const formId = form.get("id");
  const returnPath =
    formId && z.uuid().safeParse(formId).success
      ? `/admin/apps/${formId}`
      : "/admin/apps/new";
  if (!result.success)
    redirect(
      returnPath +
        "?notice=" +
        encodeURIComponent(result.error.issues[0].message),
    );
  const id = form.get("id");
  const { data, error } = await db().rpc("admin_mutate", {
    p_admin: user.id,
    p_operation: "save_app",
    p_id: id ? z.uuid().parse(id) : null,
    p_data: result.data,
  });
  if (error)
    redirect(
      returnPath +
        "?notice=" +
        encodeURIComponent(
          "Unable to save app. Check that the slug is unique.",
        ),
    );
  for (const [field, kind] of [
    ["logo", "logo"],
    ["image", "preview"],
  ] as const) {
    const image = form.get(field);
    if (!(image instanceof File) || image.size === 0) continue;
    try {
      await uploadImage(data.id, image, result.data.name, user.id, kind);
    } catch (e) {
      redirect(
        `/admin/apps/${data.id}?notice=${encodeURIComponent("App saved. " + (e instanceof Error ? e.message : "Image upload failed."))}`,
      );
    }
  }
  revalidatePath("/");
  revalidatePath("/apps");
  revalidatePath("/admin");
  redirect(`/admin/apps/${data.id}?notice=App%20saved`);
}
export async function saveTemplate(form: FormData) {
  const user = await admin();
  const id = z.uuid().parse(form.get("app_id"));
  const result = templateInput.safeParse({
    app_id: id,
    kind: form.get("kind"),
    subject: form.get("subject"),
    body: form.get("body"),
  });
  if (!result.success)
    redirect(
      `/admin/apps/${id}?notice=${encodeURIComponent(result.error.issues[0].message)}`,
    );
  const { error } = await db().rpc("admin_mutate", {
    p_admin: user.id,
    p_operation: "save_email_template",
    p_id: id,
    p_data: result.data,
  });
  if (error) throw new Error("Unable to save template.");
  revalidatePath(`/admin/apps/${id}`);
  redirect(`/admin/apps/${id}?notice=Template%20saved`);
}
export async function addImage(form: FormData) {
  const user = await admin();
  const id = z.uuid().parse(form.get("app_id"));
  const kind = z.enum(["logo", "preview"]).parse(form.get("kind") ?? "preview");
  const image = form.get("image");
  if (!(image instanceof File) || image.size === 0)
    redirect(`/admin/apps/${id}?notice=Choose%20an%20image`);
  const { data: app } = await db()
    .from("apps")
    .select("name")
    .eq("id", id)
    .single();
  if (!app) throw new Error("App not found.");
  try {
    await uploadImage(
      id,
      image,
      String(form.get("alt_text") || app.name).slice(0, 200),
      user.id,
      kind,
    );
  } catch (e) {
    redirect(
      `/admin/apps/${id}?notice=${encodeURIComponent(e instanceof Error ? e.message : "Upload failed.")}`,
    );
  }
  revalidatePath("/", "layout");
}
export async function removeImage(form: FormData) {
  const user = await admin();
  const id = z.uuid().parse(form.get("id"));
  const { data: image } = await db()
    .from("app_assets")
    .select("*")
    .eq("id", id)
    .single();
  if (!image) throw new Error("Image not found.");
  const { error } = await db().rpc("admin_mutate", {
    p_admin: user.id,
    p_operation: "remove_image",
    p_id: id,
    p_data: {},
  });
  if (error) throw new Error("Unable to remove image.");
  // The private file becomes inaccessible immediately; failed storage deletion is retried by maintenance.
  try {
    await deleteImageFile(image.storage_path);
    const removed = await db()
      .from("storage_deletions")
      .delete()
      .eq("storage_path", image.storage_path);
    if (removed.error) throw new Error("Deferred cleanup");
  } catch {
    /* Durable deletion queue retains the path for the next maintenance run. */
  }
  revalidatePath("/", "layout");
}
export async function deleteRegistration(form: FormData) {
  const user = await admin(),
    id = z.uuid().parse(form.get("id"));
  const { error } = await db().rpc("admin_delete_registration", {
    p_admin: user.id,
    p_id: id,
  });
  if (error)
    throw new Error(
      "Withdraw or reject this registration and confirm external access removal before deletion.",
    );
  revalidatePath("/admin", "layout");
}
export async function saveTestingUrl(form: FormData) {
  const user = await admin();
  const id = z.uuid().parse(form.get("id"));
  const url = z
    .string()
    .regex(/^https:\/\/play\.google\.com\/apps\/testing\/[A-Za-z0-9_.]+$/)
    .safeParse(form.get("testing_url"));
  if (!url.success)
    redirect(
      `/admin/apps/${id}?notice=Enter%20a%20valid%20Google%20Play%20testing%20URL`,
    );
  const { error } = await db().rpc("admin_mutate", {
    p_admin: user.id,
    p_operation: "save_testing_url",
    p_id: id,
    p_data: { testing_url: url.data },
  });
  if (error) throw new Error("Unable to save testing URL.");
  revalidatePath("/admin");
  revalidatePath(`/admin/apps/${id}`);
}
export async function useToken(form: FormData) {
  if (!configured()) redirect("/registration/invalid");
  const value = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .safeParse(form.get("token"));
  const action = z.enum(["verify", "withdraw"]).safeParse(form.get("action"));
  if (!value.success || !action.success) redirect("/registration/invalid");
  const { data, error } = await db().rpc("use_registration_token", {
    p_hash: hash(value.data),
    p_action: action.data,
  });
  redirect(
    `/registration/${!error && data ? (action.data === "verify" ? "verified" : "withdrawn") : "invalid"}`,
  );
}
