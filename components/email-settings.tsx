"use client";
import Link from "next/link";
import { useTransition, useState } from "react";
import { Mail, CheckCircle2, ShieldCheck, LoaderCircle } from "lucide-react";
import type { Traveller } from "@/lib/types";
import { notificationAction } from "@/app/account/notifications";
export function EmailSettings({
  user,
  demo,
}: {
  user: Traveller | null;
  demo: boolean;
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const run = (operation: Parameters<typeof notificationAction>[0]) =>
    start(async () => {
      const r = await notificationAction(operation);
      setMessage(r.error || "Email preference updated.");
    });
  return (
    <section className="card email-settings">
      <span className="email-setting-icon">
        <Mail size={24} />
      </span>
      <div className="email-setting-body">
        <div className="section-heading-inline">
          <h2>Your alerts. Your inbox.</h2>
          {user && (
            <span
              className={`status-badge ${user.notifications.state === "confirmed" && user.notifications.enabled ? "safe" : "uncertain"}`}
            >
              <span />
              {!user.notifications.enabled
                ? "Email alerts off"
                : user.notifications.state === "confirmed"
                  ? "Email alerts on"
                  : "Confirmation pending"}
            </span>
          )}
        </div>
        <p>
          Connection warnings go only to your verified email, for journeys saved
          in your account. Searching alone never subscribes you.
        </p>
        {user ? (
          <>
            <div className="verified-address">
              <ShieldCheck size={15} />
              <strong>{user.email}</strong>
              <span>Verified</span>
            </div>
            <p className="email-how">
              {demo
                ? "Demo subscriptions stay local. No confirmation email or train alert will be sent."
                : user.notifications.state === "pending"
                  ? "Open the SNS subscription email and select Confirm subscription. Then check confirmation below."
                  : "Email verification proves ownership. SNS confirmation separately gives permission to deliver journey alerts."}
            </p>
            <div className="email-setting-actions">
              {user.notifications.enabled ? (
                <button
                  className="button secondary"
                  disabled={pending}
                  onClick={() => run("disable")}
                >
                  Turn email alerts off
                </button>
              ) : (
                <button
                  className="button primary"
                  disabled={pending}
                  onClick={() => run("enable")}
                >
                  {pending ? (
                    <LoaderCircle size={15} className="spin" />
                  ) : (
                    <Mail size={15} />
                  )}
                  Enable my email alerts
                </button>
              )}
              {user.notifications.state === "pending" &&
                user.notifications.enabled && (
                  <button
                    className="button primary"
                    disabled={pending}
                    onClick={() => run(demo ? "demo-confirm" : "check")}
                  >
                    <CheckCircle2 size={15} />
                    {demo ? "Simulate confirmation" : "Check confirmation"}
                  </button>
                )}
              {user.notifications.state === "confirmed" &&
                !user.notifications.enabled && (
                  <span className="form-hint">
                    Your subscription will be rechecked when re-enabled.
                  </span>
                )}
            </div>
          </>
        ) : (
          <div className="email-signin">
            <Link href="/signup" className="button primary">
              Create your account
            </Link>
            <Link href="/login">Already registered? Sign in</Link>
          </div>
        )}
        {message && (
          <p role="status" className="email-feedback">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
