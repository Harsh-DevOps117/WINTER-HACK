"use client";
import { useState, useTransition } from "react";
import {
  Pause,
  Play,
  LoaderCircle,
  Square,
  ShieldOff,
  ShieldCheck,
} from "lucide-react";
import { adminAction } from "@/app/(workspace)/admin/actions";
export function AdminControl({
  operation,
  targetId,
  journeyId,
  label,
}: {
  operation: Parameters<typeof adminAction>[0];
  targetId?: string;
  journeyId?: string;
  label?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [armed, setArmed] = useState(false);
  const destructive = operation === "suspend" || operation === "stop";
  const Icon =
    operation === "pause"
      ? Pause
      : operation === "resume"
        ? Play
        : operation === "suspend"
          ? ShieldOff
          : operation === "restore"
            ? ShieldCheck
            : Square;
  return (
    <div className="admin-control">
      <button
        className={`button ${operation === "resume" ? "primary" : "secondary"} ${armed ? "armed" : ""}`}
        disabled={pending}
        onClick={() => {
          if (destructive && !armed) {
            setArmed(true);
            return;
          }
          start(async () => {
            const result = await adminAction(operation, targetId, journeyId);
            setError(result.error || "");
            setArmed(false);
          });
        }}
      >
        {pending ? (
          <LoaderCircle size={14} className="spin" />
        ) : (
          <Icon size={14} />
        )}{" "}
        {armed
          ? "Confirm"
          : label ||
            {
              pause: "Pause monitoring",
              resume: "Resume monitoring",
              suspend: "Suspend",
              restore: "Restore",
              stop: "Stop",
            }[operation]}
      </button>
      {armed && (
        <button className="auth-text-button" onClick={() => setArmed(false)}>
          Cancel
        </button>
      )}
      {error && (
        <span role="alert" className="admin-action-error">
          {error}
        </span>
      )}
    </div>
  );
}
