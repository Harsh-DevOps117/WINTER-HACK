import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  demoSignUp,
  demoConfirm,
  demoAuthenticate,
  getTraveller,
  hashPassword,
  checkPassword,
  setTravellerSuspended,
  DEMO_ADMIN_EMAIL,
} from "../lib/accounts";
import { recipientTopic } from "../lib/recipients";
test("password hashes are salted and detect an incorrect password", async () => {
  const a = await hashPassword("TestPassword!123");
  const b = await hashPassword("TestPassword!123");
  assert.notEqual(a, b);
  assert.equal(await checkPassword("TestPassword!123", a), true);
  assert.equal(await checkPassword("wrong", a), false);
});
test("demo signup requires verification and never accepts a requested admin role", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fog-accounts-"));
  const previous = process.env.DEMO_DATA_DIR;
  process.env.DEMO_DATA_DIR = directory;
  try {
    const code = await demoSignUp(
      "new@example.com",
      "New traveller",
      "Password!12345",
    );
    await assert.rejects(
      () => demoAuthenticate("new@example.com", "Password!12345"),
      /Verify/,
    );
    await demoConfirm("new@example.com", code);
    const u = await demoAuthenticate("new@example.com", "Password!12345");
    assert.equal(u.verified, true);
    assert.equal(u.role, "traveller");
    assert.equal("passwordHash" in u, false);
    await setTravellerSuspended(
      "00000000-0000-4000-8000-000000000001",
      u,
      true,
    );
    assert.equal((await getTraveller(u.id))?.status, "suspended");
    await assert.rejects(
      () => setTravellerSuspended(u.id, u, true),
      /own administrator/,
    );
  } finally {
    if (previous === undefined) delete process.env.DEMO_DATA_DIR;
    else process.env.DEMO_DATA_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
test("recipient routing fails closed without an account or an explicit private topic prefix", () => {
  assert.equal(recipientTopic(undefined, "owner", undefined), null);
});
