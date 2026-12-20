import {
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  randomInt,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { mkdir, readFile, writeFile, rename, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  GetCommand,
  PutCommand,
  DeleteCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { db, table } from "./aws";
import { inSequence } from "./store";
import type {
  AppSession,
  AuditEvent,
  Journey,
  Alert,
  OperatorSettings,
  Traveller,
  Snapshot,
} from "./types";
const scrypt = promisify(scryptCallback);
export const dataDirectory = () =>
  process.env.DEMO_DATA_DIR || join(process.cwd(), ".data");
export const isDemo = () => process.env.DATA_MODE !== "aws";
export const accountKey = (id: string) => ({
  pk: `OWNER#${id}`,
  sk: "ACCOUNT",
});
export const adminIndex = (entity: string, at: string) => ({
  adminPk: entity,
  adminAt: at,
});
export const DEMO_ADMIN_EMAIL = "admin@fogmode.demo";
export const DEMO_ADMIN_PASSWORD = "FogModeDemo!2026";
type DemoRecord = Traveller & {
  passwordHash: string;
  codeHash?: string;
  codeExpiresAt?: number;
  codeAttempts?: number;
  codePurpose?: "verify" | "reset";
};
type DemoAccounts = {
  users: DemoRecord[];
  sessions: AppSession[];
  settings: OperatorSettings;
  audit: AuditEvent[];
  attempts: Record<string, { count: number; until: number }>;
};
function profile(user: DemoRecord): Traveller {
  const {
    passwordHash,
    codeHash,
    codeExpiresAt,
    codeAttempts,
    codePurpose,
    ...safe
  } = user;
  return safe;
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${hash.toString("hex")}`;
}
export async function checkPassword(password: string, stored: string) {
  const [salt, raw] = stored.split(":");
  if (!salt || !raw) return false;
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(raw, "hex");
  return expected.length === hash.length && timingSafeEqual(hash, expected);
}
function codeHash(code: string) {
  return createHash("sha256").update(code).digest("hex");
}
async function readAccounts(): Promise<DemoAccounts> {
  try {
    return JSON.parse(
      await readFile(join(dataDirectory(), "accounts.json"), "utf8"),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return {
      users: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          email: DEMO_ADMIN_EMAIL,
          name: "Demo operator",
          verified: true,
          role: "admin",
          status: "active",
          createdAt: new Date().toISOString(),
          notifications: { enabled: false, state: "off" },
          revision: 0,
          passwordHash: await hashPassword(DEMO_ADMIN_PASSWORD),
        },
      ],
      sessions: [],
      settings: { monitoringPaused: false },
      audit: [],
      attempts: {},
    };
  }
}
async function writeAccounts(data: DemoAccounts) {
  await mkdir(dataDirectory(), { recursive: true });
  const path = join(dataDirectory(), "accounts.json");
  const temp = `${path}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(data), { mode: 0o600 });
  await rename(temp, path);
}
export async function demoSignUp(
  email: string,
  name: string,
  password: string,
) {
  return inSequence(async () => {
    const data = await readAccounts();
    if (data.users.some((u) => u.email === email))
      throw new Error("Use sign in or password reset for an existing account.");
    const code = String(randomInt(100000, 1000000));
    const user: DemoRecord = {
      id: randomUUID(),
      email,
      name,
      passwordHash: await hashPassword(password),
      verified: false,
      role: "traveller",
      status: "active",
      createdAt: new Date().toISOString(),
      notifications: { enabled: false, state: "off" },
      revision: 0,
      codeHash: codeHash(code),
      codeExpiresAt: Date.now() + 600000,
      codeAttempts: 0,
      codePurpose: "verify",
    };
    data.users.push(user);
    await writeAccounts(data);
    return code;
  });
}
export async function demoIssueCode(
  email: string,
  purpose: "verify" | "reset",
) {
  return inSequence(async () => {
    const data = await readAccounts();
    const u = data.users.find((u) => u.email === email);
    if (!u) return undefined;
    const code = String(randomInt(100000, 1000000));
    u.codeHash = codeHash(code);
    u.codeExpiresAt = Date.now() + 600000;
    u.codeAttempts = 0;
    u.codePurpose = purpose;
    await writeAccounts(data);
    return code;
  });
}
export async function demoConfirm(
  email: string,
  code: string,
  newPassword?: string,
) {
  return inSequence(async () => {
    const data = await readAccounts();
    const u = data.users.find((u) => u.email === email);
    if (
      !u ||
      !u.codeExpiresAt ||
      u.codeExpiresAt < Date.now() ||
      (u.codeAttempts || 0) >= 5
    )
      throw new Error("Verification code expired. Request a new code.");
    u.codeAttempts = (u.codeAttempts || 0) + 1;
    await writeAccounts(data);
    if (
      u.codeHash !== codeHash(code) ||
      u.codePurpose !== (newPassword ? "reset" : "verify")
    )
      throw new Error("Incorrect verification code.");
    if (newPassword) {
      u.passwordHash = await hashPassword(newPassword);
      data.sessions = data.sessions.filter((s) => s.ownerId !== u.id);
    } else u.verified = true;
    delete u.codeHash;
    delete u.codeExpiresAt;
    delete u.codePurpose;
    await writeAccounts(data);
  });
}
export async function demoAuthenticate(email: string, password: string) {
  return inSequence(async () => {
    const data = await readAccounts();
    const attempt = data.attempts[email];
    if (attempt && attempt.until > Date.now() && attempt.count >= 5)
      throw new Error("Too many attempts. Try again in 15 minutes.");
    const u = data.users.find((u) => u.email === email);
    const valid = u
      ? await checkPassword(password, u.passwordHash)
      : await checkPassword(password, data.users[0].passwordHash);
    if (!u || !valid) {
      data.attempts[email] = {
        count: attempt && attempt.until > Date.now() ? attempt.count + 1 : 1,
        until: Date.now() + 900000,
      };
      await writeAccounts(data);
      throw new Error("Email or password is incorrect.");
    }
    if (!u.verified) throw new Error("Verify your email before signing in.");
    delete data.attempts[email];
    await writeAccounts(data);
    return profile(u);
  });
}
export async function getTraveller(id: string): Promise<Traveller | undefined> {
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      const user = data.users.find((u) => u.id === id);
      return user ? profile(user) : undefined;
    });
  const r = await db.send(
    new GetCommand({
      TableName: table(),
      Key: accountKey(id),
      ConsistentRead: true,
    }),
  );
  return r.Item?.value;
}
export async function saveTraveller(
  value: Traveller,
  expectedRevision?: number,
) {
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      const index = data.users.findIndex((u) => u.id === value.id);
      if (index < 0) throw new Error("Account not found.");
      if (
        expectedRevision !== undefined &&
        data.users[index].revision !== expectedRevision
      )
        throw new Error("Account changed. Refresh and try again.");
      data.users[index] = { ...data.users[index], ...value };
      await writeAccounts(data);
    });
  await db.send(
    new PutCommand({
      TableName: table(),
      Item: {
        ...accountKey(value.id),
        ...adminIndex("USER", value.createdAt),
        value,
        revision: value.revision,
      },
      ConditionExpression:
        expectedRevision === undefined
          ? "attribute_not_exists(pk)"
          : "revision = :rev",
      ...(expectedRevision !== undefined
        ? { ExpressionAttributeValues: { ":rev": expectedRevision } }
        : {}),
    }),
  );
}
export async function saveSession(session: AppSession) {
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      data.sessions = [
        session,
        ...data.sessions.filter((s) => s.expiresAt > Date.now() / 1000),
      ].slice(0, 1000);
      await writeAccounts(data);
    });
  await db.send(
    new PutCommand({
      TableName: table(),
      Item: {
        pk: `SESSION#${session.id}`,
        sk: "SESSION",
        value: session,
        expiresAt: session.expiresAt,
      },
    }),
  );
}
export async function getSession(id: string): Promise<AppSession | undefined> {
  if (!/^[a-f0-9]{64}$/.test(id)) return undefined;
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      return data.sessions.find(
        (s) => s.id === id && s.expiresAt > Date.now() / 1000,
      );
    });
  const r = await db.send(
    new GetCommand({
      TableName: table(),
      Key: { pk: `SESSION#${id}`, sk: "SESSION" },
      ConsistentRead: true,
    }),
  );
  const value = r.Item?.value as AppSession | undefined;
  return value && value.expiresAt > Date.now() / 1000 ? value : undefined;
}
export async function deleteSession(id: string) {
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      data.sessions = data.sessions.filter((s) => s.id !== id);
      await writeAccounts(data);
    });
  await db.send(
    new DeleteCommand({
      TableName: table(),
      Key: { pk: `SESSION#${id}`, sk: "SESSION" },
    }),
  );
}
export async function getOperatorSettings(): Promise<OperatorSettings> {
  if (isDemo())
    return inSequence(async () => ({ ...(await readAccounts()).settings }));
  const r = await db.send(
    new GetCommand({
      TableName: table(),
      Key: { pk: "SYSTEM", sk: "SETTINGS" },
      ConsistentRead: true,
    }),
  );
  return r.Item?.value || { monitoringPaused: false };
}
export async function setMonitoringPaused(actorId: string, paused: boolean) {
  const at = new Date().toISOString();
  const audit: AuditEvent = {
    id: randomUUID(),
    actorId,
    action: paused ? "monitoring.paused" : "monitoring.resumed",
    target: "system",
    at,
  };
  const value = { monitoringPaused: paused, changedAt: at, changedBy: actorId };
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      data.settings = value;
      data.audit.unshift(audit);
      data.audit = data.audit.slice(0, 100);
      await writeAccounts(data);
    });
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Put: {
            TableName: table(),
            Item: { pk: "SYSTEM", sk: "SETTINGS", value },
          },
        },
        {
          Put: {
            TableName: table(),
            Item: {
              pk: "SYSTEM",
              sk: `AUDIT#${at}#${audit.id}`,
              ...adminIndex("AUDIT", at),
              value: audit,
              expiresAt: Math.floor(Date.now() / 1000) + 2592000,
            },
          },
        },
      ],
    }),
  );
}
export async function auditAction(
  actorId: string,
  action: string,
  target: string,
) {
  const value: AuditEvent = {
    id: randomUUID(),
    actorId,
    action,
    target,
    at: new Date().toISOString(),
  };
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      data.audit.unshift(value);
      data.audit = data.audit.slice(0, 100);
      await writeAccounts(data);
    });
  await db.send(
    new PutCommand({
      TableName: table(),
      Item: {
        pk: "SYSTEM",
        sk: `AUDIT#${value.at}#${value.id}`,
        ...adminIndex("AUDIT", value.at),
        value,
        expiresAt: Math.floor(Date.now() / 1000) + 2592000,
      },
    }),
  );
}
export async function getAdminData() {
  if (isDemo()) {
    const accounts = await inSequence(() => readAccounts());
    const files = await readdir(
      /* turbopackIgnore: true */ dataDirectory(),
    ).catch(() => []);
    const states: Snapshot[] = [];
    for (const f of files.filter((f) => /^[a-f0-9-]{36}\.json$/.test(f))) {
      try {
        states.push(
          JSON.parse(
            await readFile(
              /* turbopackIgnore: true */ join(
                /* turbopackIgnore: true */ dataDirectory(),
                f,
              ),
              "utf8",
            ),
          ),
        );
      } catch {
        /* a concurrently removed preview is ignored */
      }
    }
    return {
      users: accounts.users.map(profile).slice(-100).reverse(),
      journeys: states
        .flatMap((s) => s.journeys)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100),
      alerts: states
        .flatMap((s) => s.alerts)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 100),
      audit: accounts.audit.slice(0, 100),
      settings: accounts.settings,
    };
  }
  const query = async <T>(kind: string) => {
    const r = await db.send(
      new QueryCommand({
        TableName: table(),
        IndexName: "admin",
        KeyConditionExpression: "adminPk = :kind",
        ExpressionAttributeValues: { ":kind": kind },
        ScanIndexForward: false,
        Limit: 100,
      }),
    );
    return (r.Items || [])
      .filter((i) => !i.expiresAt || Number(i.expiresAt) > Date.now() / 1000)
      .map((i) => i.value as T);
  };
  const [users, journeys, alerts, audit, settings] = await Promise.all([
    query<Traveller>("USER"),
    query<Journey>("JOURNEY"),
    query<Alert>("ALERT"),
    query<AuditEvent>("AUDIT"),
    getOperatorSettings(),
  ]);
  return { users, journeys, alerts, audit, settings };
}
export async function setTravellerSuspended(
  actorId: string,
  target: Traveller,
  suspended: boolean,
) {
  if (actorId === target.id)
    throw new Error("You cannot suspend your own administrator account.");
  const value: Traveller = {
    ...target,
    status: suspended ? "suspended" : "active",
    revision: target.revision + 1,
  };
  const audit: AuditEvent = {
    id: randomUUID(),
    actorId,
    action: suspended ? "traveller.suspended" : "traveller.restored",
    target: target.id,
    at: new Date().toISOString(),
  };
  if (isDemo())
    return inSequence(async () => {
      const data = await readAccounts();
      const idx = data.users.findIndex((u) => u.id === target.id);
      if (idx < 0 || data.users[idx].revision !== target.revision)
        throw new Error("Account changed. Refresh and try again.");
      data.users[idx] = { ...data.users[idx], ...value };
      data.audit.unshift(audit);
      await writeAccounts(data);
    });
  await db.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Put: {
            TableName: table(),
            Item: {
              ...accountKey(target.id),
              ...adminIndex("USER", target.createdAt),
              value,
              revision: value.revision,
            },
            ConditionExpression: "revision = :rev",
            ExpressionAttributeValues: { ":rev": target.revision },
          },
        },
        {
          Put: {
            TableName: table(),
            Item: {
              pk: "SYSTEM",
              sk: `AUDIT#${audit.at}#${audit.id}`,
              ...adminIndex("AUDIT", audit.at),
              value: audit,
              expiresAt: Math.floor(Date.now() / 1000) + 2592000,
            },
          },
        },
      ],
    }),
  );
}
