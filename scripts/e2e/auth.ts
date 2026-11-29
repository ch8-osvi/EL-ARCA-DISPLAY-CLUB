import { expect, type PlaywrightWorkerArgs } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export async function ensureAuth(
  playwright: PlaywrightWorkerArgs["playwright"],
  destination: string,
) {
  const api = await playwright.request.newContext({
    baseURL: "http://localhost:3102",
    storageState: fs.existsSync(destination)
      ? destination
      : { cookies: [], origins: [] },
  });
  try {
    expect((await (await api.get("/__audit_ready")).json()).isolated).toBe(
      true,
    );
    const current = await (await api.get("/api/auth/session")).json();
    if (current.authenticated !== true) {
      const login = await api.post("/api/auth/session", {
        data: { password: "QA-local-audit-2026" },
        headers: { origin: "http://localhost:3102" },
      });
      expect(
        login.ok(),
        "El servidor QA debe permitir su contraseña ficticia",
      ).toBe(true);
    }
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    await api.storageState({ path: destination });
  } finally {
    await api.dispose();
  }
}
