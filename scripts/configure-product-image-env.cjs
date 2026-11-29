// Configure only the requested Vercel variables. No AWS settings are changed.
const readline = require("node:readline");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
if (process.stdin.isTTY) process.stdin.setRawMode(true);
console.log(
  "Esperando claves por entrada estándar; no se guardarán ni imprimirán.",
);
const input = readline.createInterface({
  input: process.stdin,
  terminal: false,
});
input.once("line", (line) => {
  input.close();
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  try {
    const { accessKeyId, secretAccessKey } = JSON.parse(line);
    if (typeof accessKeyId !== "string" || typeof secretAccessKey !== "string")
      throw new Error("InvalidSettings");
    const cli = path.join(
      process.env.APPDATA,
      "npm/node_modules/vercel/dist/index.js",
    );
    for (const [name, value, sensitive] of [
      ["S3_ACCESS_KEY", accessKeyId, true],
      ["S3_SECRET_ACCESS_KEY", secretAccessKey, true],
      ["S3_BUCKET", "osw-next-ecommerce", false],
      ["S3_REGION", "us-east-2", false],
    ]) {
      const result = spawnSync(
        process.execPath,
        [
          cli,
          "env",
          "add",
          name,
          "production",
          "--yes",
          "--force",
          "--scope",
          "team_ZQpdrw8a2AMGriaBiIhDZema",
          ...(sensitive ? ["--sensitive"] : []),
        ],
        { input: value, encoding: "utf8", timeout: 60000, windowsHide: true },
      );
      if (result.status !== 0)
        throw new Error(`VercelConfigurationFailed:${name}`);
      console.log(
        `${name}: configurada en producción${sensitive ? " como secreto" : ""}.`,
      );
    }
  } catch (error) {
    console.error(
      "Configuración incompleta:",
      String(error.message)
        .replace(/[A-Za-z0-9/+_=]{20,}/g, "[redacted]")
        .slice(0, 180),
    );
    process.exitCode = 1;
  }
});
