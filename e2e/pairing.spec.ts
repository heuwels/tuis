import { test, expect, Page } from "@playwright/test";
import { cleanupTestData } from "./cleanup";

const DEVICE_NAME = `E2E Test Device ${Date.now()}`;
const TOKEN_NAME = `E2E Test Token ${Date.now()}`;

async function dismissUserPickerIfVisible(page: Page) {
  await page.waitForLoadState("networkidle");
  const dialog = page.getByRole("dialog");
  const isVisible = await dialog.isVisible().catch(() => false);
  if (isVisible) {
    const heading = dialog.getByRole("heading");
    const text = await heading.textContent().catch(() => "");
    if (text === "Who are you?" || text === "Switch User") {
      const userButton = dialog.locator("button").first();
      if (await userButton.isVisible().catch(() => false)) {
        await userButton.click();
        await expect(dialog).not.toBeVisible({ timeout: 3000 });
      }
    }
  }
}

test.afterAll(async ({ request }) => {
  await cleanupTestData(request, "tokens", "Device: E2E Test Device%");
  await cleanupTestData(request, "tokens", "E2E Test Token%");
});

test.describe.serial("Device pairing and access control", () => {
  test("server info is public", async ({ request }) => {
    const response = await request.get("/api/info");
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.name).toBe("Tuis");
    expect(body.apiVersion).toBe(1);
    expect(body.passwordRequired).toBe(false);
  });

  test("settings shows a pairing QR code and code", async ({ page }) => {
    await page.goto("/settings");
    await dismissUserPickerIfVisible(page);

    await expect(page.getByText("Pair a device")).toBeVisible();
    await page.getByRole("button", { name: "Show pairing code" }).click();

    const panel = page.getByTestId("pairing-code");
    await expect(panel.getByRole("img", { name: "QR code for pairing" })).toBeVisible();
    await expect(panel.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)).toBeVisible();
    await expect(panel.getByText(/Expires in \d+:\d{2}/)).toBeVisible();
  });

  test("a paired device token works on household routes", async ({ request }) => {
    const paired = await request.post("/api/pair", { data: { deviceName: DEVICE_NAME } });
    expect(paired.status()).toBe(201);
    const { token } = await paired.json();

    const households = await request.get("/api/households", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(households.ok()).toBeTruthy();
    const [household] = await households.json();

    const tasks = await request.get(`/api/households/${household.id}/tasks`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(tasks.ok()).toBeTruthy();
  });

  test("a token without the scope is refused on household routes", async ({ request }) => {
    const created = await request.post("/api/tokens", {
      data: { name: TOKEN_NAME, scopes: ["shopping:read"] },
    });
    const { token } = await created.json();

    const households = await (await request.get("/api/households")).json();
    const tasks = await request.get(`/api/households/${households[0].id}/tasks`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(tasks.status()).toBe(403);
  });

  test("tokens cannot create more tokens", async ({ request }) => {
    const paired = await request.post("/api/pair", { data: { deviceName: DEVICE_NAME } });
    const { token } = await paired.json();
    const response = await request.post("/api/tokens", {
      headers: { Authorization: `Bearer ${token}` },
      data: { name: TOKEN_NAME, scopes: ["tasks:read"] },
    });
    expect(response.status()).toBe(403);
  });

  test("a forged verification header does not skip the token check", async ({ request }) => {
    const response = await request.get("/api/tasks", {
      headers: { Authorization: "Bearer tuis_forged", "x-tuis-token-verified": "tasks:read" },
    });
    expect(response.status()).toBe(401);
  });
});
