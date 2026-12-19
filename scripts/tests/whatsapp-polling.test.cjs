const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("whatsapp-bridge/server.js", "utf8");
const worker = source.slice(
  source.indexOf("async function worker()"),
  source.indexOf("async function start()"),
);
function harness(options = {}) {
  const state = {
    working: false,
    stopping: false,
    workTimer: null,
    nextPoll: 500,
    ACTIVE_POLL_MS: 500,
    IDLE_POLL_MAX_MS: 30000,
    ERROR_POLL_MAX_MS: 60000,
    wakeRequested: false,
    connected: true,
    phone: "",
    protocol: 3,
    preparationLimit: 2,
    lastError: "",
    lastHeartbeat: 0,
    flushReceipts: async () => {},
    flushIncoming: async () => {},
    cloud: async () => ({ messages: [], processed: false, protocol: 3 }),
    kickPreparation() {},
    updateProfile() {},
    clearTimeout() {},
    setTimeout(fn, delay) {
      state.delay = delay;
      return { unref() {} };
    },
    console: { warn() {} },
    ...options,
  };
  vm.createContext(state);
  vm.runInContext(worker, state);
  return state;
}
test("el puente omite preparación en reposo y la mantiene con trabajo o servidor anterior", async () => {
  let starts = 0;
  let response = { preparationPending: false };
  const s = harness({
    cloud: async () => response,
    kickPreparation() {
      starts++;
    },
  });
  for (let i = 0; i < 10; i++) await s.worker();
  assert.equal(starts, 0);
  response = { preparationPending: true };
  await s.worker();
  response = {};
  await s.worker();
  assert.equal(starts, 2);
});
test("idle worker backs off to 30 seconds, within the 60-second heartbeat window", async () => {
  const s = harness();
  for (let i = 0; i < 12; i++) await s.worker();
  assert.equal(s.delay, 30000);
  assert.equal(s.working, false);
});
test("cloud errors back off to one minute instead of retrying every half second", async () => {
  const s = harness({
    cloud: async () => {
      throw new Error("HTTP 503");
    },
  });
  for (let i = 0; i < 10; i++) await s.worker();
  assert.equal(s.delay, 60000);
  assert.equal(s.lastError, "HTTP 503");
});
test("disconnected WhatsApp also backs off", async () => {
  const s = harness({ connected: false });
  for (let i = 0; i < 10; i++) await s.worker();
  assert.equal(s.delay, 30000);
});
test("processed work returns to fast polling and pending local activity wakes immediately", async () => {
  const s = harness({
    nextPoll: 30000,
    cloud: async () => ({ processed: true }),
  });
  await s.worker();
  assert.equal(s.delay, 500);
  s.wakeRequested = true;
  await s.worker();
  assert.equal(s.delay, 0);
  assert.equal(s.wakeRequested, false);
});
