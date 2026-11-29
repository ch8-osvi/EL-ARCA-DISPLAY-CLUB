// Disposable preview DB + real image storage. Never connects to the business DB name.
const readline = require("node:readline"),
  crypto = require("node:crypto"),
  path = require("node:path"),
  { spawn } = require("node:child_process");
require("./local-network.cjs");
const mongoose = require("mongoose"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
const database = "codex_img_preview_" + crypto.randomBytes(6).toString("hex");
const uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
if (process.stdin.isTTY) process.stdin.setRawMode(true);
console.log(
  "Esperando credenciales por entrada oculta para una vista previa aislada.",
);
const input = readline.createInterface({
  input: process.stdin,
  terminal: false,
});
let child,
  cleaning = false;
async function cleanup() {
  if (cleaning) return;
  cleaning = true;
  child?.kill();
  try {
    if (mongoose.connection.readyState !== 1)
      await mongoose.connect(uri.toString(), { autoIndex: false });
    if (
      mongoose.connection.name === database &&
      /^codex_img_preview_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
    console.log("Base temporal eliminada.");
    process.exit(0);
  }
}
process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
input.once("line", async (line) => {
  input.close();
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  try {
    const credentials = JSON.parse(line);
    await mongoose.connect(uri.toString(), { autoIndex: false });
    const { Product } = loadSource("src/lib/models/Product.ts");
    await Product.create([
      {
        id: "qa-photo-battery",
        marca: "SAMSUNG",
        modelo: "A50 / A505",
        categoria: "BATERIA",
        calidad: "NEXCORE DIAGNOSTICO",
        precio: 15,
        stock: 7,
        isHidden: false,
      },
      {
        id: "qa-no-photo",
        marca: "SAMSUNG",
        modelo: "A50 / A505",
        categoria: "DISPLAY",
        calidad: "ORIGINAL",
        precio: 20,
        stock: 5,
        isHidden: false,
      },
    ]);
    const rates = loadSource("src/lib/exchangeRate.ts");
    process.env.MONGODB_URI = uri.toString();
    await rates.saveActiveExchangeRate(870);
    await mongoose.disconnect();
    console.log("Base temporal preparada; datos del negocio intactos.");
    child = spawn(
      process.execPath,
      [
        "--require",
        "./scripts/local-network.cjs",
        "node_modules/next/dist/bin/next",
        "dev",
        "--port",
        "3012",
      ],
      {
        cwd: path.resolve(__dirname, ".."),
        env: {
          ...process.env,
          MONGODB_URI: uri.toString(),
          S3_BUCKET: "osw-next-ecommerce",
          S3_REGION: "us-east-2",
          S3_ACCESS_KEY: credentials.accessKeyId,
          S3_SECRET_ACCESS_KEY: credentials.secretAccessKey,
        },
        stdio: ["ignore", "inherit", "inherit"],
        windowsHide: true,
      },
    );
    child.on("exit", () => {
      if (!cleaning) void cleanup();
    });
  } catch (error) {
    console.error("Vista previa no iniciada:", {
      name: error.name,
      code: error.code,
      codeName: error.codeName,
      message: String(error.message)
        .replace(/mongodb\S+/g, "[uri]")
        .slice(0, 250),
    });
    await cleanup();
  }
});
