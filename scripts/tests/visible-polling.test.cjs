const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { pollWhileVisible } = loadSource("src/lib/pollWhileVisible.ts");

test("chat: una lectura a la vez, reposo oculto y actualización al volver", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const document = new EventTarget();
  global.document = document;
  let calls = 0,
    release,
    lastSignal;
  const stop = pollWhileVisible(
    async (signal) => {
      calls++;
      lastSignal = signal;
      await new Promise((resolve) => {
        release = resolve;
      });
    },
    8000,
    (error) => assert.fail(error),
  );
  t.after(() => {
    stop();
    delete global.document;
  });
  t.mock.timers.tick(0);
  assert.equal(calls, 1);
  t.mock.timers.tick(60000);
  assert.equal(calls, 1);
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  release();
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(60000);
  assert.equal(calls, 1);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(0);
  assert.equal(calls, 2);
  stop();
  assert.equal(lastSignal.aborted, true);
  release();
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(60000);
  assert.equal(calls, 2);
});
