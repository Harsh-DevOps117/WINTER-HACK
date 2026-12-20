"use client";
import Link from "next/link";
import { useActionState, useState, useEffect } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import { accountAction, type AccountFormState } from "@/app/account/actions";
import { SIGNUP_EMAIL_KEY } from "@/lib/signup-handoff";
export function LoginForm({
  demo = false,
  initialStep = "signin",
  unavailable = false,
}: {
  demo?: boolean;
  unavailable?: boolean;
  initialStep?: "signin" | "signup";
}) {
  const [state, action, pending] = useActionState(
    accountAction,
    {} as AccountFormState,
  );
  const [step, setStep] = useState<AccountFormState["step"]>(initialStep);
  useEffect(() => {
    if (state.step) setStep(state.step);
  }, [state]);
  // The landing footer hands an address over in session storage, never in the URL.
  const [handoff, setHandoff] = useState("");
  useEffect(() => {
    if (initialStep !== "signup") return;
    try {
      const saved = sessionStorage.getItem(SIGNUP_EMAIL_KEY) ?? "";
      sessionStorage.removeItem(SIGNUP_EMAIL_KEY);
      if (saved.length <= 254) setHandoff(saved);
    } catch {
      // Storage can be unavailable in private modes; the field just starts empty.
    }
  }, [initialStep]);
  const email = state.email || handoff;
  const verification = step === "verify" || step === "reset";
  return (
    <>
      {unavailable && (
        <div className="auth-unavailable" role="alert">
          <Mail size={20} />
          <div>
            <strong>Email verification is not connected yet.</strong>
            <p>
              No email has been sent. Please try again after service setup is
              complete.
            </p>
          </div>
        </div>
      )}
      <div className="auth-tabs">
        <button
          type="button"
          className={step === "signin" ? "selected" : ""}
          onClick={() => setStep("signin")}
        >
          Sign in
        </button>
        <button
          type="button"
          className={step === "signup" ? "selected" : ""}
          onClick={() => setStep("signup")}
        >
          Create account
        </button>
      </div>
      <form action={action} className="account-form">
        <input type="hidden" name="operation" value={step} />
        {step === "signup" && (
          <label>
            Your name
            <input
              name="name"
              required
              minLength={2}
              maxLength={60}
              autoComplete="name"
              placeholder="What should we call you?"
            />
          </label>
        )}
        <label>
          Email address
          <input
            key={email}
            name="email"
            type="email"
            required
            defaultValue={email}
            autoComplete="email"
            maxLength={254}
            placeholder="you@example.com"
            readOnly={verification}
          />
        </label>
        {verification && (
          <label>
            Verification code
            <input
              name="code"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="6-digit code"
            />
          </label>
        )}
        {(step === "signin" || step === "signup" || step === "reset") && (
          <label>
            {step === "reset" ? "New password" : "Password"}
            <input
              name="password"
              type="password"
              required
              minLength={step === "signin" ? 1 : 12}
              maxLength={128}
              autoComplete={
                step === "signin" ? "current-password" : "new-password"
              }
              placeholder={
                step === "signin"
                  ? "Your password"
                  : "12+ characters, Aa, number & symbol"
              }
            />
          </label>
        )}
        {state.error && (
          <p role="alert" className="form-error">
            {state.error}
          </p>
        )}
        {state.message && (
          <p role="status" className="auth-message">
            <CheckCircle2 size={15} />
            {state.message}
          </p>
        )}
        {demo && !unavailable && state.demoCode && verification && (
          <div className="demo-code">
            <Mail size={16} />
            <div>
              <strong>
                Demo verification code: <code>{state.demoCode}</code>
              </strong>
              <small>No email was sent. Live mode uses your inbox.</small>
            </div>
          </div>
        )}
        <button className="button primary" disabled={pending || unavailable}>
          {pending ? (
            <LoaderCircle size={16} className="spin" />
          ) : (
            <ArrowRight size={16} />
          )}
          {
            {
              signin: "Sign in",
              signup: "Create my account",
              verify: "Verify email",
              forgot: "Send reset code",
              reset: "Reset password",
            }[step || "signin"]
          }
        </button>
      </form>
      {step === "verify" && (
        <form action={action} className="resend-form">
          <input type="hidden" name="operation" value="resend" />
          <input type="hidden" name="email" value={email} />
          <button
            className="auth-text-button"
            disabled={pending || unavailable}
          >
            Resend verification code
          </button>
        </form>
      )}
      {step === "signin" && (
        <button className="auth-text-button" onClick={() => setStep("forgot")}>
          Forgot your password?
        </button>
      )}
      {(step === "forgot" || step === "reset") && (
        <button className="auth-text-button" onClick={() => setStep("signin")}>
          Back to sign in
        </button>
      )}
      <p className="auth-privacy">
        <ShieldCheck size={14} /> Your journeys stay private. Emails are opt-in.
      </p>
      {demo && (
        <details className="demo-admin-help">
          <summary>Explore the admin demo</summary>
          <p>
            Email: <strong>admin@fogmode.demo</strong>
            <br />
            Password: <code>FogModeDemo!2026</code>
            <br />
            These credentials work in local demo mode only.
          </p>
        </details>
      )}
      {demo && (
        <Link className="back-to-demo" href="/">
          Continue exploring the demo <ArrowRight size={13} />
        </Link>
      )}
    </>
  );
}
