const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

test("comprobante de devolución: espera el transporte y conserva el fallo sin relanzarlo", async () => {
  let finish;
  const { requestRefundPrint } = loadSource("src/lib/refundPrint.ts", {
    "@/components/PrintTicket": {
      printRefundViaBluetooth: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
      printRefundViaUsb: async () => {
        throw new Error("USB desconectado");
      },
    },
  });
  let completed = false;
  const task = requestRefundPrint({}, "bluetooth").then((result) => {
    completed = true;
    return result;
  });
  assert.equal(completed, false);
  finish({ success: false, error: "Bluetooth no disponible" });
  assert.deepEqual(await task, {
    success: false,
    error: "Bluetooth no disponible",
  });
  assert.deepEqual(await requestRefundPrint({}, "usb"), {
    success: false,
    error: "USB desconectado",
  });
});

test("comprobante de devolución: envía los datos solo al modo seleccionado", async () => {
  const calls = [];
  const { requestRefundPrint } = loadSource("src/lib/refundPrint.ts", {
    "@/components/PrintTicket": {
      printRefundTicket: (data) => calls.push(data),
      printRefundViaUsb: async () => ({ success: true }),
    },
  });
  const ticket = { orderNumber: "QA" };
  assert.deepEqual(await requestRefundPrint(ticket, "system"), {
    success: true,
  });
  assert.deepEqual(calls, [ticket]);
  assert.deepEqual(await requestRefundPrint(ticket, "usb"), { success: true });
});
