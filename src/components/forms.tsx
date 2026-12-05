"use client";
import { useActionState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import Script from "next/script";
import { login, register, signup } from "@/app/actions";
import { useSecurityNonce } from "./security-nonce";
import { ArrowUpRight, CheckCircle2, LoaderCircle } from "lucide-react";
const initial = { ok: false, message: "" };
type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}
export function Captcha({ resetKey }: { resetKey?: unknown }) {
  const nonce = useSecurityNonce();
  const container = useRef<HTMLDivElement>(null),
    widget = useRef<string | undefined>(undefined);
  const mount = useCallback(() => {
    if (
      container.current &&
      window.turnstile &&
      widget.current === undefined &&
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    ) {
      widget.current = window.turnstile.render(container.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
      });
    }
  }, []);
  useEffect(() => {
    mount();
    return () => {
      if (widget.current !== undefined) {
        window.turnstile?.remove(widget.current);
        widget.current = undefined;
      }
    };
  }, [mount]);
  useEffect(() => {
    if (widget.current !== undefined) window.turnstile?.reset(widget.current);
  }, [resetKey]);
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? (
    <>
      <Script
        id="find-turnstile"
        nonce={nonce}
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={mount}
      />
      <div ref={container} />
    </>
  ) : null;
}
export function RegistrationForm({
  appId,
  enabled,
  email = "",
}: {
  appId: string;
  enabled: boolean;
  email?: string;
}) {
  const [state, action, pending] = useActionState(register, initial);
  if (!enabled) return <p>Registration is closed.</p>;
  return (
    <form action={action} className="form-stack">
      <input type="hidden" name="appId" value={appId} />
      <label>
        Google Play email
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          defaultValue={email}
          autoComplete="email"
          placeholder="you@example.com"
        />
      </label>
      <p className="hint email-help">
        Use the Google account you use for Google Play.
      </p>
      <label className="trap" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <label className="check">
        <input type="checkbox" name="consent" required />
        <span>
          I agree to testing emails and the{" "}
          <Link href="/privacy">privacy notice</Link>.
        </span>
      </label>
      <Captcha resetKey={state} />
      <button className="button primary" disabled={pending || state.ok}>
        {pending ? (
          <>
            <LoaderCircle size={17} className="loading-spin" />
            Submitting…
          </>
        ) : state.ok ? (
          <>
            <CheckCircle2 size={18} />
            Interest received
          </>
        ) : (
          <>
            Register interest
            <ArrowUpRight size={18} />
          </>
        )}
      </button>
      {state.message && (
        <p role="status" className={state.ok ? "success" : "error"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);
  return (
    <form action={action} className="form-stack">
      <label>
        Email
        <input name="email" type="email" required autoComplete="username" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          maxLength={256}
        />
      </label>
      <Captcha resetKey={state} />
      <button className="button primary" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      {state.message && (
        <p role="alert" className="error">
          {state.message}
        </p>
      )}
    </form>
  );
}
export function SignupForm() {
  const [state, action, pending] = useActionState(signup, initial);
  return (
    <form action={action} className="form-stack">
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength={10}
          maxLength={256}
          autoComplete="new-password"
        />
      </label>
      <p className="hint">At least 10 characters.</p>
      <label>
        Confirm password
        <input
          name="confirm"
          type="password"
          required
          minLength={10}
          maxLength={256}
          autoComplete="new-password"
        />
      </label>
      <Captcha resetKey={state} />
      <button className="button primary" disabled={pending || state.ok}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      {state.message && (
        <p role="status" className={state.ok ? "success" : "error"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
