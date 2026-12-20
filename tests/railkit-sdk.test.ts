import test from "node:test";
import assert from "node:assert/strict";
import {
  createSdkTransport,
  ProviderError,
  type RailkitSdk,
} from "../lib/railkit-sdk";
import {
  createProviderRequester,
  type ProviderCacheEntry,
  type ProviderCacheStore,
} from "../lib/railkit-cache";

function fixtureSdk(overrides: Partial<RailkitSdk> = {}): RailkitSdk {
  const result = async () => ({ success: true, data: { route: [] } });
  return {
    configure() {},
    getTrainInfo: result,
    trackTrain: result,
    searchTrainBetweenStations: result,
    liveAtStation: result,
    stationRoutes: result as unknown as RailkitSdk["stationRoutes"],
    stationsByName: result,
    ...overrides,
  };
}
test("official SDK is configured once and receives documented operation arguments", async () => {
  let configured = 0;
  const calls: unknown[] = [];
  const sdk = fixtureSdk({
    configure(key) {
      assert.equal(key, "test-secret-never-shipped");
      configured++;
    },
    async trackTrain(...args) {
      calls.push(args);
      return { success: true, data: { lastUpdate: "20-Dec-2026 10:00" } };
    },
    async searchTrainBetweenStations(...args) {
      calls.push(args);
      return { success: true, data: [] };
    },
    async liveAtStation(...args) {
      calls.push(args);
      return { success: true, data: { trains: [] } };
    },
  });
  const client = createSdkTransport({
    key: async () => "test-secret-never-shipped",
    sdk: async () => sdk,
  });
  const [live] = await Promise.all([
    client.call("live", ["12345", "20-12-2026"]),
    client.call("search", ["PUNE", "KYN", "21-12-2026"]),
    client.call("station", ["KYN"]),
  ]);
  assert.equal(configured, 1);
  assert.deepEqual(live, { lastUpdate: "20-Dec-2026 10:00" });
  assert.deepEqual(calls, [
    ["12345", "20-12-2026"],
    ["PUNE", "KYN", "21-12-2026"],
    ["KYN", 8],
  ]);
});
test("SDK failures never expose raw request details or keys", async () => {
  const client = createSdkTransport({
    key: async () => "private-key",
    sdk: async () =>
      fixtureSdk({
        async getTrainInfo() {
          throw new Error("request failed with private-key in URL");
        },
      }),
  });
  await assert.rejects(
    () => client.call("info", ["12345"]),
    (error: unknown) =>
      error instanceof ProviderError &&
      error.code === "unavailable" &&
      !error.message.includes("private-key"),
  );
});
test("SDK error and malformed envelopes cannot be mistaken for data", async () => {
  for (const value of [
    { success: false, statusCode: 429, error: "key details" },
    { success: false },
    { route: [] },
  ]) {
    const client = createSdkTransport({
      key: async () => "key",
      sdk: async () =>
        fixtureSdk({
          async getTrainInfo() {
            return value;
          },
        }),
    });
    await assert.rejects(() => client.call("info", ["12345"]), ProviderError);
  }
});
test("missing secret is retried after configuration and consumes no SDK call", async () => {
  let key = "";
  let calls = 0;
  const client = createSdkTransport({
    key: async () => key,
    sdk: async () =>
      fixtureSdk({
        async getTrainInfo() {
          calls++;
          return { success: true, data: {} };
        },
      }),
  });
  await assert.rejects(() => client.call("info", ["12345"]), ProviderError);
  assert.equal(calls, 0);
  key = "new-key";
  await client.call("info", ["12345"]);
  assert.equal(calls, 1);
});
test("SDK call has a bounded response time", async () => {
  const client = createSdkTransport({
    key: async () => "key",
    timeoutMs: 5,
    sdk: async () =>
      fixtureSdk({
        async getTrainInfo() {
          return new Promise(() => {});
        },
      }),
  });
  await assert.rejects(
    () => client.call("info", ["12345"]),
    (error: unknown) =>
      error instanceof ProviderError && error.code === "timeout",
  );
});
function storage() {
  const values = new Map<string, ProviderCacheEntry>();
  const leases = new Map<string, string>();
  const store: ProviderCacheStore = {
    async read(key) {
      return values.get(key);
    },
    async claim(key, lease) {
      if (leases.has(key)) return false;
      leases.set(key, lease);
      return true;
    },
    async write(key, lease, value) {
      if (leases.get(key) === lease) {
        values.set(key, value);
        leases.delete(key);
      }
    },
    async release(key, lease) {
      if (leases.get(key) === lease) leases.delete(key);
    },
  };
  return { store, values, leases };
}
test("shared cache and concurrent requests consume one budget slot, preserving upstream time", async () => {
  const { store } = storage();
  let charged = 0;
  let calls = 0;
  const reserve = async () => {
    charged++;
  };
  const request = createProviderRequester(store, reserve, () => 1000);
  const record = { lastUpdate: "20-Dec-2026 08:00", timeline: [] };
  const load = async () => {
    calls++;
    return record;
  };
  const data = await Promise.all(
    Array.from({ length: 20 }, () =>
      request("live:12345", 120000, load, (x) => x),
    ),
  );
  assert.equal(charged, 1);
  assert.equal(calls, 1);
  assert.deepEqual(data[0], record);
  const otherProcess = createProviderRequester(store, reserve, () => 2000);
  assert.deepEqual(
    await otherProcess("live:12345", 120000, load, (x) => x),
    record,
  );
  assert.equal(charged, 1);
});
test("distributed refresh lease prevents simultaneous uncached upstream calls", async () => {
  const { store } = storage();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let charged = 0;
  const first = createProviderRequester(store, async () => {
    charged++;
    entered();
    await gate;
  });
  const second = createProviderRequester(store, async () => {
    charged++;
  });
  const running = first(
    "search:PUNE:KYN",
    100,
    async () => [],
    (x) => x,
  );
  await started;
  await assert.rejects(
    () =>
      second(
        "search:PUNE:KYN",
        100,
        async () => [],
        (x) => x,
      ),
    (e: unknown) => e instanceof ProviderError && e.code === "busy",
  );
  release();
  await running;
  assert.equal(charged, 1);
});
test("budget exhaustion blocks the SDK request and releases its lease", async () => {
  const { store, leases } = storage();
  let calls = 0;
  const request = createProviderRequester(store, async () => {
    throw new ProviderError("quota");
  });
  await assert.rejects(
    () =>
      request(
        "info:12345",
        100,
        async () => {
          calls++;
          return {};
        },
        (x) => x,
      ),
    ProviderError,
  );
  assert.equal(calls, 0);
  assert.equal(leases.size, 0);
});
test("expired data is not silently returned after a failed provider refresh", async () => {
  const { store, values } = storage();
  values.set("live:12345", {
    data: { lastUpdate: "old timestamp" },
    freshUntil: 100,
  });
  const request = createProviderRequester(
    store,
    async () => {},
    () => 200,
  );
  await assert.rejects(
    () =>
      request(
        "live:12345",
        100,
        async () => {
          throw new ProviderError("unavailable");
        },
        (x) => x,
      ),
    ProviderError,
  );
  assert.equal(
    (values.get("live:12345")!.data as { lastUpdate: string }).lastUpdate,
    "old timestamp",
  );
});
