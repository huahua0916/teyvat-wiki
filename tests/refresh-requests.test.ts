import { test } from "node:test";
import assert from "node:assert/strict";
import { createRefreshRequests } from "../app/utils/refresh-requests.ts";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("concurrent readers join one request and freshness expires", async () => {
  let now = 0, calls = 0;
  const requests = createRefreshRequests(() => now);
  const wait = deferred();
  const fetch = async () => { calls++; await wait.promise; };
  const first = requests.run("account", 60_000, fetch);
  const second = requests.run("account", 60_000, fetch);
  assert.equal(first, second);
  wait.resolve();
  await first;
  await requests.run("account", 60_000, fetch);
  assert.equal(calls, 1);
  now = 60_000;
  await requests.run("account", 60_000, fetch);
  assert.equal(calls, 2);
});

test("failed requests can retry immediately", async () => {
  const requests = createRefreshRequests();
  await assert.rejects(requests.run("account", 60_000, async () => { throw Error("offline"); }));
  let called = false;
  await requests.run("account", 60_000, async () => { called = true; });
  assert.equal(called, true);
});

test("manual reload after a write does not join an older read", async () => {
  let now = 0, calls = 0;
  const requests = createRefreshRequests(() => now);
  const old = deferred();
  const first = requests.run("artifacts:A", 30_000, () => old.promise);
  requests.invalidate("artifacts:A");
  await requests.run("artifacts:A", 30_000, async () => { calls++; });
  now = 29_000;
  old.resolve(); await first;
  now = 30_001;
  await requests.run("artifacts:A", 30_000, async () => { calls++; });
  assert.equal(calls, 2, "old response must not extend freshness of new data");
});

test("accounts, collections and app instances do not share freshness", async () => {
  const requests = createRefreshRequests();
  let calls = 0;
  const fetch = async () => { calls++; };
  await requests.run("artifacts:A", 30_000, fetch);
  await requests.run("artifacts:B", 30_000, fetch);
  await requests.run("characters:A", 30_000, fetch);
  await createRefreshRequests().run("artifacts:A", 30_000, fetch);
  assert.equal(calls, 4);
});

test("login result supersedes pending session check without another request", async () => {
  const requests = createRefreshRequests();
  const old = deferred();
  const pending = requests.run("account", 60_000, () => old.promise);
  requests.markFresh("account");
  old.resolve(); await pending;
  let calls = 0;
  await requests.run("account", 60_000, async () => { calls++; });
  assert.equal(calls, 0);
});
