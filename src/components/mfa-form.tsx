"use client";
import { useActionState } from "react";
import {
  beginMfa,
  verifyMfa,
  type MfaState,
} from "@/app/account/security/actions";
import { Captcha } from "./forms";
export function MfaForm() {
  const [setup, start, pending] = useActionState(beginMfa, {
    message: "",
  } as MfaState);
  const [verification, verify, verifying] = useActionState(verifyMfa, {
    message: "",
  });
  return (
    <div>
      {!setup.factorId ? (
        <form action={start} className="form-stack">
          <Captcha resetKey={setup} action="mfa" />
          <button className="button primary" disabled={pending}>
            {pending ? "Loading…" : "Set up or verify authenticator"}
          </button>
        </form>
      ) : (
        <div className="form-stack">
          {setup.qr && (
            <img
              width={220}
              height={220}
              src={
                setup.qr.startsWith("data:")
                  ? setup.qr
                  : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qr)}`
              }
              alt="Authenticator setup QR code"
            />
          )}
          {setup.secret && (
            <p className="hint">
              Manual setup key: <code>{setup.secret}</code>
            </p>
          )}
          <form action={verify} className="form-stack">
            <input type="hidden" name="factorId" value={setup.factorId} />
            <label>
              Authenticator code
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
            </label>
            <Captcha resetKey={verification} action="mfa" />
            <button className="button primary" disabled={verifying}>
              {verifying ? "Verifying…" : "Verify access"}
            </button>
          </form>
        </div>
      )}
      <p role="status">{verification.message || setup.message}</p>
    </div>
  );
}
