"use client";
import { useEffect, useRef, useState, useTransition, useId } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  X,
  ArrowRight,
  TrainFront,
  Check,
  LoaderCircle,
  RefreshCw,
  Bell,
  BellOff,
  MoreHorizontal,
  CloudFog,
  Clock,
  ArrowUpRight,
} from "lucide-react";
import {
  addJourney,
  changeJourney,
  refreshJourney,
  simulate,
  savePreferences,
} from "@/app/actions";
import type { Preferences, Leg } from "@/lib/types";
import { istDate } from "@/lib/provider-date";
export function NewJourney({
  preferences,
  initial,
  label = "Plan a journey",
}: {
  preferences: Preferences;
  initial?: { first: Leg; second: Leg };
  label?: string;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [open]);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const v = (name: string) => String(data.get(name) || "");
    const timestamp = (name: string) =>
      new Date(`${v(name)}+05:30`).toISOString();
    try {
      const leg = (prefix: string) => ({
        number: v(`${prefix}Number`),
        name: v(`${prefix}Name`),
        from: v(`${prefix}From`),
        fromCode: v(`${prefix}FromCode`),
        to: v(`${prefix}To`),
        toCode: v(`${prefix}ToCode`),
        departureAt: timestamp(`${prefix}Departure`),
        arrivalAt: timestamp(`${prefix}Arrival`),
      });
      const payload = {
        leg1: leg("first"),
        leg2: leg("second"),
        transferMinutes: Number(data.get("transfer")),
        extraBuffer: Number(data.get("buffer")),
        alertsEnabled: data.get("alerts") === "on",
      };
      start(async () => {
        const result = await addJourney(payload);
        if (result.error) setError(result.error);
        else {
          setOpen(false);
          setError("");
          setStep(1);
        }
      });
    } catch {
      setError("Please enter valid departure and arrival dates.");
    }
  };
  const goToTransfer = () => {
    const inputs =
      dialog.current?.querySelectorAll<HTMLInputElement>("fieldset input");
    for (const input of inputs || []) {
      if (!input.reportValidity()) {
        setStep(1);
        return;
      }
    }
    setError("");
    setStep(2);
  };
  const today = istDate(new Date().toISOString());
  const initialValue = (prefix: string, field: keyof Leg) =>
    initial?.[prefix === "first" ? "first" : "second"]?.[field] || "";
  const inputDate = (value: string) => {
    const date = new Date(Date.parse(value) + 330 * 60000);
    return date.toISOString().slice(0, 16);
  };
  return (
    <>
      <button
        className="button primary"
        onClick={() => {
          setStep(1);
          setOpen(true);
        }}
      >
        <Plus size={17} /> {label}
      </button>
      <dialog
        aria-labelledby={titleId}
        ref={dialog}
        className="journey-dialog"
        onCancel={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) setOpen(false);
        }}
      >
        <div className="modal-heading">
          <div>
            <span className="eyebrow">YOUR WAY HOME</span>
            <h2 id={titleId}>Two trains. One less worry.</h2>
            <p>Add your trip. We’ll watch the connection.</p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close journey form"
            onClick={() => setOpen(false)}
          >
            <X size={21} />
          </button>
        </div>
        <form
          onSubmit={submit}
          onInvalid={() => {
            setStep(1);
            setError(
              "Please complete both train details before starting monitoring.",
            );
          }}
        >
          <div className="form-tabs">
            <button
              type="button"
              className={step === 1 ? "selected" : ""}
              onClick={() => setStep(1)}
            >
              <span>1</span> Your trains
            </button>
            <button
              type="button"
              className={step === 2 ? "selected" : ""}
              onClick={goToTransfer}
            >
              <span>2</span> Transfer & alerts
            </button>
          </div>
          <div hidden={step !== 1}>
            {["first", "second"].map((prefix, i) => (
              <fieldset key={prefix} className="leg-fields">
                <legend>
                  <TrainFront size={17} />
                  {i === 0 ? "First train" : "Connecting train"}
                </legend>
                <div className="field-grid">
                  <label>
                    Train number
                    <input
                      required
                      name={`${prefix}Number`}
                      defaultValue={initialValue(prefix, "number")}
                      inputMode="numeric"
                      pattern="[0-9]{5}"
                      placeholder={i === 0 ? "e.g. 12124" : "e.g. 12109"}
                      maxLength={5}
                    />
                  </label>
                  <label>
                    Train name
                    <input
                      required
                      name={`${prefix}Name`}
                      defaultValue={initialValue(prefix, "name")}
                      placeholder="Train name"
                      maxLength={80}
                    />
                  </label>
                  <label>
                    From station
                    <input
                      required
                      name={`${prefix}From`}
                      defaultValue={initialValue(prefix, "from")}
                      placeholder={i === 0 ? "Pune" : "Kalyan"}
                      maxLength={80}
                    />
                  </label>
                  <label>
                    Station code
                    <input
                      required
                      name={`${prefix}FromCode`}
                      defaultValue={initialValue(prefix, "fromCode")}
                      placeholder={i === 0 ? "PUNE" : "KYN"}
                      pattern="[A-Za-z]{2,6}"
                      maxLength={6}
                      className="uppercase"
                    />
                  </label>
                  <label>
                    To station
                    <input
                      required
                      name={`${prefix}To`}
                      defaultValue={initialValue(prefix, "to")}
                      placeholder={i === 0 ? "Kalyan" : "Nashik Road"}
                      maxLength={80}
                    />
                  </label>
                  <label>
                    Station code
                    <input
                      required
                      name={`${prefix}ToCode`}
                      defaultValue={initialValue(prefix, "toCode")}
                      placeholder={i === 0 ? "KYN" : "NK"}
                      pattern="[A-Za-z]{2,6}"
                      maxLength={6}
                      className="uppercase"
                    />
                  </label>
                  <label>
                    Departure · IST
                    <input
                      required
                      type="datetime-local"
                      name={`${prefix}Departure`}
                      defaultValue={
                        initialValue(prefix, "departureAt")
                          ? inputDate(initialValue(prefix, "departureAt"))
                          : `${today}T${i === 0 ? "18:00" : "21:30"}`
                      }
                    />
                  </label>
                  <label>
                    Arrival · IST
                    <input
                      required
                      type="datetime-local"
                      name={`${prefix}Arrival`}
                      defaultValue={
                        initialValue(prefix, "arrivalAt")
                          ? inputDate(initialValue(prefix, "arrivalAt"))
                          : `${today}T${i === 0 ? "21:00" : "23:45"}`
                      }
                    />
                  </label>
                </div>
              </fieldset>
            ))}
            <p className="form-hint">
              Use full dates for overnight journeys. Both legs must connect at
              the same station.
            </p>
          </div>
          <div hidden={step !== 2} className="transfer-step">
            <div className="transfer-illustration">
              <Clock size={36} />
              <h3>A little breathing room.</h3>
              <p>
                Tell us how much time you need to change trains. We allow extra
                time when platforms differ or are unknown.
              </p>
            </div>
            <div className="field-grid">
              <label>
                Walking time (minutes)
                <input
                  required
                  type="number"
                  name="transfer"
                  min={1}
                  max={60}
                  defaultValue={preferences.transferMinutes}
                />
              </label>
              <label>
                Personal buffer (minutes)
                <input
                  required
                  type="number"
                  name="buffer"
                  min={0}
                  max={30}
                  defaultValue={preferences.extraBuffer}
                />
              </label>
            </div>
            <label className="checkbox-label">
              <input
                name="alerts"
                type="checkbox"
                defaultChecked={preferences.alertsEnabled}
              />
              <span>
                <strong>Give me a heads-up</strong>
                <small>
                  Connection risk, missing updates, and the next possible
                  service.
                </small>
              </span>
            </label>
            <div className="info-note">
              <Bell size={17} />
              <span>
                Demo alerts stay in this workspace. Live alerts go only to your
                verified email after you enable and confirm email alerts in
                Preferences.
              </span>
            </div>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <button
              type="button"
              className="button secondary"
              onClick={() => (step === 2 ? setStep(1) : setOpen(false))}
            >
              {step === 2 ? "Back" : "Cancel"}
            </button>
            {step === 1 ? (
              <button
                key="continue"
                type="button"
                className="button primary"
                onClick={goToTransfer}
              >
                Transfer & alerts <ArrowRight size={16} />
              </button>
            ) : (
              <button
                key="submit"
                type="submit"
                className="button primary"
                disabled={pending}
              >
                {pending ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <Check size={17} />
                )}{" "}
                Start monitoring
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
export function RefreshOverview() {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") start(() => router.refresh());
    };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return (
    <button
      className="button secondary refresh-button"
      disabled={pending}
      onClick={() => start(() => router.refresh())}
    >
      <RefreshCw size={15} className={pending ? "spin" : ""} />
      <span>Refresh overview</span>
    </button>
  );
}
export function JourneyControls({
  id,
  enabled,
  demo,
  active = true,
}: {
  id: string;
  enabled: boolean;
  demo: boolean;
  active?: boolean;
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [menu, setMenu] = useState(false);
  const run = (fn: () => Promise<{ error?: string; success?: boolean }>) =>
    start(async () => {
      setMessage("");
      const r = await fn();
      if (r.error) setMessage(r.error);
      setMenu(false);
    });
  return (
    <div className="journey-actions">
      <button
        className="subtle-button"
        disabled={pending || !active}
        onClick={() => run(() => changeJourney(id, "toggle"))}
        aria-label={
          enabled ? "Turn journey alerts off" : "Turn journey alerts on"
        }
      >
        {enabled ? <Bell size={14} /> : <BellOff size={14} />} Alerts{" "}
        {enabled ? "on" : "off"}
      </button>
      {demo && active && (
        <div className="menu-wrap">
          <button
            className="subtle-button"
            disabled={pending}
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
          >
            <MoreHorizontal size={17} />
            <span className="sr-only">Journey options</span>
          </button>
          {menu && (
            <div className="dropdown">
              <span className="dropdown-label">TRY A SCENARIO</span>
              <button onClick={() => run(() => simulate(id, "delay"))}>
                <Clock size={15} /> Increase delay
              </button>
              <button onClick={() => run(() => simulate(id, "stale"))}>
                <CloudFog size={15} /> Patchy updates
              </button>
              <button onClick={() => run(() => simulate(id, "recover"))}>
                <Check size={15} /> Connection recovers
              </button>
              <button onClick={() => run(() => refreshJourney(id))}>
                <RefreshCw size={15} /> Check demo connection
              </button>
              <hr />
              <button
                className="danger"
                onClick={() => run(() => changeJourney(id, "stop"))}
              >
                <X size={15} /> Stop monitoring
              </button>
            </div>
          )}
        </div>
      )}
      {!demo && active && (
        <button
          className="subtle-button danger"
          disabled={pending}
          onClick={() => run(() => changeJourney(id, "stop"))}
        >
          Stop monitoring
        </button>
      )}
      {message && (
        <p className="action-error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
export function PreferencesForm({
  value,
  demo,
}: {
  value: Preferences;
  demo: boolean;
}) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form
      className="preferences-form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => {
          const result = await savePreferences({
            transferMinutes: Number(data.get("transfer")),
            extraBuffer: Number(data.get("buffer")),
            alertsEnabled: data.get("alerts") === "on",
          });
          setMessage(
            result.error ||
              "Preferences saved. These defaults apply to new journeys.",
          );
        });
      }}
    >
      <div className="settings-section">
        <span className="icon-tile">
          <Clock size={22} />
        </span>
        <div>
          <h3>Your transfer time</h3>
          <p>
            Make room for the way you travel. These defaults apply to new
            journeys.
          </p>
          <div className="field-grid">
            <label>
              Walking time · minutes
              <input
                type="number"
                name="transfer"
                defaultValue={value.transferMinutes}
                min={1}
                max={60}
                required
              />
            </label>
            <label>
              Extra buffer · minutes
              <input
                type="number"
                name="buffer"
                defaultValue={value.extraBuffer}
                min={0}
                max={30}
                required
              />
            </label>
          </div>
        </div>
      </div>
      <div className="settings-section">
        <span className="icon-tile">
          <Bell size={22} />
        </span>
        <div>
          <h3>Stay in the loop</h3>
          <p>We’ll alert you when a connection needs your attention.</p>
          <label className="checkbox-label">
            <input
              type="checkbox"
              name="alerts"
              defaultChecked={value.alertsEnabled}
            />{" "}
            Enable alerts for new journeys
          </label>
          <p className="form-hint">
            {demo
              ? "Demo mode: no emails or SMS are sent."
              : "Your email consent is managed above. This switch is the default for alerts on new journeys."}
          </p>
        </div>
      </div>
      <div className="preferences-footer">
        <p role="status">{message}</p>
        <button className="button primary" disabled={pending}>
          {pending ? (
            <LoaderCircle size={16} className="spin" />
          ) : (
            <Check size={16} />
          )}{" "}
          Save preferences
        </button>
      </div>
    </form>
  );
}
