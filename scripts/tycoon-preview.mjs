import fs from "node:fs";
import path from "node:path";

// Build Output API v3. Only the prerendered game and its public files.
const build = fs.readFileSync(".next/BUILD_ID", "utf8").trim();
if (!/^[A-Za-z0-9_-]+$/.test(build)) throw Error("BUILD_ID inválido");
const folder = ".vercel/tycoon-" + build;
const output = folder + "/.vercel/output";
const root = output + "/static";
fs.mkdirSync(root, { recursive: true });
if (fs.readdirSync(root).length)
  throw Error("Usa un directorio de salida limpio");
fs.copyFileSync(".vercel/project.json", folder + "/.vercel/project.json");
const html = fs.readFileSync(".next/server/app/elarcagame.html", "utf8");
fs.writeFileSync(root + "/game.html", html);
fs.cpSync("public/elarcagame", root + "/elarcagame", { recursive: true });
for (const [, file] of html.matchAll(
  /(?:href|src)="\/_next\/(static\/[a-zA-Z0-9_.\/-]+)"/g,
)) {
  if (file.includes("..")) throw Error("Ruta inválida");
  const dest = root + "/_next/" + file;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(".next/" + file, dest);
}
fs.cpSync(".next/static/media", root + "/_next/static/media", {
  recursive: true,
});
fs.writeFileSync(
  output + "/config.json",
  JSON.stringify({
    version: 3,
    routes: [
      { src: "^/(?:elarcagame/?)?$", dest: "/game.html" },
      { handle: "filesystem" },
    ],
  }),
);
console.log(folder);
