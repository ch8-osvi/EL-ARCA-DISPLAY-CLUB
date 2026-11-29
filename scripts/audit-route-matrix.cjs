// Inventory is generated from source; HTTP evidence comes only from an actual run.
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const output = process.argv[2] || "docs/qa-2026-11-22";
const normalize = (file) => file.replaceAll("\\", "/");
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? files(file) : [normalize(file)];
  });
}
function exported(node) {
  return node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}
function actions(file) {
  const ast = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const result = new Set();
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "includes" &&
      ts.isArrayLiteralExpression(node.expression.expression) &&
      node.arguments[0] &&
      /^(?:[\w]+\.)?action$/.test(node.arguments[0].getText(ast))
    ) {
      for (const element of node.expression.expression.elements)
        if (ts.isStringLiteral(element)) result.add(element.text);
    }
    if (
      ts.isBinaryExpression(node) &&
      [
        ts.SyntaxKind.EqualsEqualsEqualsToken,
        ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ].includes(node.operatorToken.kind)
    ) {
      for (const [key, value] of [
        [node.left, node.right],
        [node.right, node.left],
      ]) {
        if (
          /^(?:[\w]+\.)?action$/.test(key.getText(ast)) &&
          ts.isStringLiteral(value)
        )
          result.add(value.text);
      }
    }
    if (
      ts.isSwitchStatement(node) &&
      /^(?:[\w]+\.)?action$/.test(node.expression.getText(ast))
    ) {
      for (const clause of node.caseBlock.clauses)
        if (ts.isCaseClause(clause) && ts.isStringLiteral(clause.expression))
          result.add(clause.expression.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return [...result].sort();
}
const extra = {
  "/api/admin/seguimiento": ["src/lib/competition/service.ts"],
  "/api/whatsapp/admin/campaigns": ["src/lib/whatsapp/campaigns.ts"],
};
const evidencePath = "test-results/api-guards.json";
const evidence = fs.existsSync(evidencePath)
  ? JSON.parse(fs.readFileSync(evidencePath, "utf8"))
  : [];
const concrete = (route) =>
  route
    .replace("[id]", "00000000-0000-4000-8000-000000000000")
    .replace("[size]", "thumb");
const pages = files("src/app")
  .filter((file) => file.endsWith("/page.tsx"))
  .map((file) => ({
    route: file.replace("src/app", "").replace("/page.tsx", "") || "/",
    file,
  }));
const api = files("src/app/api")
  .filter((file) => file.endsWith("/route.ts"))
  .map((file) => {
    const ast = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const methods = ast.statements
      .filter(
        (node) =>
          ts.isFunctionDeclaration(node) &&
          exported(node) &&
          /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(
            node.name?.text || "",
          ),
      )
      .map((node) => node.name.text);
    const route = file.replace("src/app", "").replace("/route.ts", "");
    return {
      route,
      file,
      methods: methods.map((method) => ({
        method,
        observedGuardStatus:
          evidence.find(
            (row) => row.route === concrete(route) && row.method === method,
          )?.status ?? null,
      })),
      actions: [
        ...new Set([file, ...(extra[route] || [])].flatMap(actions)),
      ].sort(),
    };
  });
const result = {
  generatedAt: new Date().toISOString(),
  pages,
  api,
  totals: {
    pages: pages.length,
    routes: api.length,
    methods: api.reduce((n, row) => n + row.methods.length, 0),
    observedMethods: api.reduce(
      (n, row) =>
        n + row.methods.filter((m) => m.observedGuardStatus !== null).length,
      0,
    ),
  },
  evidence: evidencePath,
  evidenceModifiedAt: fs.existsSync(evidencePath)
    ? fs.statSync(evidencePath).mtime.toISOString()
    : null,
  limitation:
    "HTTP status proves the tested access/error contract, not the success of every business action. Functional evidence and pending cases are in acciones.md.",
};
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(
  path.join(output, "rutas.json"),
  JSON.stringify(result, null, 2) + "\n",
);
const link = (file) => `[fuente](../../${file})`;
const lines = [
  "# Inventario de rutas",
  "",
  `Generado: ${result.generatedAt}. ${result.totals.pages} pantallas, ${result.totals.routes} rutas API y ${result.totals.methods} métodos.`,
  "",
  "Los estados son respuestas reales de la comprobación HTTP sin sesión, con cuerpos vacíos cuando corresponde. 200 en una lectura pública y 400/403/404/503 en entradas deliberadamente inválidas o servicios sin configurar son resultados esperados. La cobertura funcional se detalla en [acciones.md](acciones.md).",
  "",
  "## Pantallas",
  "",
  "| Ruta | Fuente |",
  "|---|---|",
  ...pages.map((row) => `| ${row.route} | ${link(row.file)} |`),
  "",
  "## API",
  "",
  "| Ruta | Métodos y estado observado | Acciones declaradas | Fuente |",
  "|---|---|---|---|",
  ...api.map(
    (row) =>
      `| ${row.route} | ${row.methods.map((m) => `${m.method}: ${m.observedGuardStatus ?? "pendiente"}`).join("; ")} | ${row.actions.join(", ") || "Lectura o contrato directo"} | ${link(row.file)} |`,
  ),
  "",
  "No se incluyen valores de credenciales, cookies ni contenidos de mensajes reales.",
  "",
];
fs.writeFileSync(path.join(output, "rutas.md"), lines.join("\n"));
if (fs.existsSync("test-results/results.json")) {
  const report = JSON.parse(
    fs.readFileSync("test-results/results.json", "utf8"),
  );
  const tests = [];
  function collect(suite) {
    for (const spec of suite.specs || [])
      for (const test of spec.tests || []) {
        const final = test.results?.at(-1);
        tests.push({
          title: spec.title,
          file: spec.file,
          status: final?.status || "notRun",
          durationMs: final?.duration || 0,
        });
      }
    for (const child of suite.suites || []) collect(child);
  }
  collect(report);
  fs.writeFileSync(
    path.join(output, "navegador.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        startTime: report.stats?.startTime,
        total: tests.length,
        passed: tests.filter((t) => t.status === "passed").length,
        failed: tests.filter((t) => !["passed", "skipped"].includes(t.status))
          .length,
        skipped: tests.filter((t) => t.status === "skipped").length,
        tests,
      },
      null,
      2,
    ) + "\n",
  );
}
console.log(JSON.stringify(result.totals));
if (result.totals.observedMethods !== result.totals.methods)
  process.exitCode = 1;
