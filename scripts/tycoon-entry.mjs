export async function enter(page) {
  const option = page
    .locator(".welcome")
    .getByRole("button", { name: /^(Continuar|Nueva partida)$/ })
    .first();
  await option.waitFor();
  if (page.viewportSize().width >= 1000) await option.press("Enter");
  else await option.tap();
  await page.locator(".welcome").waitFor({ state: "hidden" });
}
