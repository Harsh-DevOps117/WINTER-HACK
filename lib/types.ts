export type RiskStatus =
  "safe" | "tight" | "at-risk" | "uncertain" | "missed" | "cancelled";
export type Leg = {
  number: string;
  name: string;
  from: string;
  fromCode: string;
  to: string;
  toCode: string;
  departureAt: string;
  arrivalAt: string;
  platform?: string;
};
export type Observation = {
  updatedAt: string | null;
  arrivalAt: string;
  departureAt: string;
  platform?: string;
  cancelled: boolean;
  departed?: boolean;
};
export type Alternative = {
  number: string;
  name: string;
  departureAt: string;
  arrivalAt: string;
  platform?: string;
  verified: boolean;
};
export type Decision = {
  status: RiskStatus;
  marginMinutes: number | null;
  transferMin: number;
  transferMax: number;
  stale: boolean;
  /** The connecting train has not reported yet, so its timetable departure was used. */
  scheduleBased?: boolean;
  /** The first train has not started and has no live data yet. */
  pending?: boolean;
  reason: string;
  signature: string;
  evaluatedAt: string;
};
export type Journey = {
  id: string;
  ownerId: string;
  leg1: Leg;
  leg2: Leg;
  transferMinutes: number;
  extraBuffer: number;
  alertsEnabled: boolean;
  active: boolean;
  createdAt: string;
  first: Observation;
  second: Observation;
  alternatives: Alternative[];
  decision: Decision;
  riskReadings: number;
  lastSignature?: string;
  lastAlertAt?: string;
  lastAlertStatus?: RiskStatus;
  revision: number;
  nextCheckAt: number;
  expiresAt: number;
};
export type Alert = {
  id: string;
  journeyId: string;
  ownerId: string;
  at: string;
  status: RiskStatus;
  title: string;
  message: string;
  simulated: boolean;
  delivery: "simulated" | "pending" | "sent" | "skipped";
  deliveryReason?: string;
  expiresAt: number;
};
export type Preferences = {
  transferMinutes: number;
  extraBuffer: number;
  alertsEnabled: boolean;
};
export const defaultPreferences: Preferences = {
  transferMinutes: 10,
  extraBuffer: 5,
  alertsEnabled: true,
};
export type Snapshot = {
  journeys: Journey[];
  alerts: Alert[];
  preferences: Preferences;
};

export type Traveller = {
  id: string;
  email: string;
  name: string;
  verified: boolean;
  role: "traveller" | "admin";
  status: "active" | "suspended";
  createdAt: string;
  username?: string;
  notifications: {
    enabled: boolean;
    state: "off" | "pending" | "confirmed";
    topicArn?: string;
    subscriptionArn?: string;
    requestedAt?: string;
  };
  revision: number;
};
export type AppSession = {
  id: string;
  ownerId: string;
  expiresAt: number;
  idToken?: string;
  accessToken?: string;
};
export type OperatorSettings = {
  monitoringPaused: boolean;
  changedAt?: string;
  changedBy?: string;
};
export type AuditEvent = {
  id: string;
  actorId: string;
  action: string;
  target: string;
  at: string;
};
