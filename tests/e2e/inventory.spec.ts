import { createReadStream } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { inventoryDay } from "../../lib/inventory";

const navigation = (page: Page) => page.getByRole("navigation", { name: "Workspace" });
const stockSearch = (page: Page) => page.getByRole("searchbox", { name: "Search stock" });
const quoteRow = (page: Page, sku: string) => page.getByRole("row").filter({ hasText: sku });

test("private stock workflow saves packs, daily checks and purchase lists", async ({ page, browser }, info) => {
  const sku = `QA-${info.project.name.toUpperCase() || "CHROMIUM"}`;
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inventory overview", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add item", exact: true })).toBeEnabled();
  await expect(navigation(page).getByRole("link")).toHaveCount(5);
  await expect(page.getByRole("link", { name: /checkout|whatsapp/i })).toHaveCount(0);

  await navigation(page).getByRole("link", { name: "Stock register" }).click();
  await expect(page.getByRole("heading", { name: "Stock register", level: 1 })).toBeVisible();
  await stockSearch(page).fill("Thums Up 2 L");
  await expect(quoteRow(page, "THUMS-UP-3")).toBeVisible();
  await expect(quoteRow(page, "THUMS-UP-2")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Department" })).toBeVisible();

  await page.getByRole("button", { name: "Add item", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add an item" });
  await editor.getByLabel("Product name").fill("QA Cleaning Cloth");
  await editor.getByLabel("SKU").fill(sku);
  await editor.getByLabel("Pack or unit").fill("3-pack");
  await editor.getByLabel("Department").selectOption("household");
  await editor.getByLabel("Starting count").fill("7");
  await editor.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await stockSearch(page).fill(sku);
  const item = quoteRow(page, sku);
  const amount = item.getByRole("textbox", { name: /Quantity for/ });
  await expect(amount).toHaveValue("7");
  await item.getByRole("button", { name: `Decrease ${sku}` }).click();
  await expect(amount).toHaveValue("6");
  await expect(page.getByText("Saved locally")).toBeVisible();
  await amount.fill("0");
  await expect(item.getByText("Out of stock", { exact: true })).toBeVisible();
  await page.reload();
  await stockSearch(page).fill(sku);
  await expect(amount).toHaveValue("0");
  await page.getByRole("button", { name: "Out of stock", exact: true }).click();
  await expect(item).toBeVisible();
  await page.getByRole("button", { name: "Low stock", exact: true }).click();
  await expect(item).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await stockSearch(page).fill(sku);
  await item.getByRole("button", { name: `Edit ${sku}` }).click();
  const editing = page.getByRole("dialog", { name: "Edit item" });
  await editing.getByLabel("Target stock").fill("12");
  await editing.getByRole("button", { name: "Save item" }).click();
  await expect(editing).toBeHidden();

  const db = new DatabaseSync(process.env.INVENTORY_TEST_DB_PATH!);
  db.prepare("UPDATE stock_checks SET day = ? WHERE item_id = (SELECT id FROM items WHERE sku = ?)")
    .run(inventoryDay(new Date(Date.now() - 86_400_000)), sku);
  db.close();
  await page.goto("/?view=daily");
  await stockSearch(page).fill(sku);
  await item.getByRole("button", { name: `Verify ${sku}` }).click();
  await expect(item.getByText("Checked", { exact: true })).toBeVisible();
  await navigation(page).getByRole("link", { name: /Purchase list/ }).click();
  await expect(quoteRow(page, sku)).toContainText("12");
  if (info.project.use.browserName === "chromium" || !info.project.use.browserName) {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(page.getByText("Purchase list copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(sku);
  }
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const download = await file;
  const path = await download.path();
  let csv = "";
  for await (const bytes of createReadStream(path, { encoding: "utf8" })) csv += bytes;
  expect(csv).toContain(sku);
  expect(csv).toContain('"0","12","12"');
  await page.getByRole("button", { name: /supplier number/i }).click();
  await page.getByLabel("Supplier WhatsApp number").fill("9670000000");
  await page.getByRole("button", { name: "Save number" }).click();
  await page.getByRole("button", { name: "Preview WhatsApp message" }).click();
  const share = page.getByRole("link", { name: "Open WhatsApp" });
  const url = new URL((await share.getAttribute("href"))!);
  expect(url.pathname).toBe("/919670000000");
  expect(url.searchParams.get("text")).toContain(`12 × QA Cleaning Cloth (3-pack) [${sku}]`);

  await navigation(page).getByRole("link", { name: "Print supplies" }).click();
  await expect(page.getByRole("heading", { name: "Xerox & printing supplies", level: 1 })).toBeVisible();
  await stockSearch(page).fill("PRINT-A3");
  const paper = quoteRow(page, "PRINT-A3");
  const paperQuantity = paper.getByRole("textbox", { name: /Quantity for/ });
  await paperQuantity.fill("1");
  await expect(paper.getByText("Low stock")).toBeVisible();
  const independent = await browser.newPage();
  try {
    await independent.goto(new URL("/?view=printing", page.url()).href);
    await stockSearch(independent).fill("PRINT-A3");
    await expect(quoteRow(independent, "PRINT-A3").getByRole("textbox")).toHaveValue("1");
  } finally {
    await independent.close();
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("overview offers configurable weather and remains usable without the provider", async ({ page }, info) => {
  if (!process.env.INVENTORY_VERIFY_LIVE_WEATHER) {
    await page.route("**/api/weather", route => route.fulfill({ json: {
      reading: { temperature: 27.1, humidity: 66, wind: 15.8, symbol: "partlycloudy_day", observedAt: new Date().toISOString() }
    }}));
  }
  await page.goto("/");
  const weather = page.getByRole("region", { name: "Local weather" });
  await weather.getByRole("button", { name: /Set location|Change location/ }).click();
  await weather.getByRole("combobox", { name: "Weather city" }).selectOption("Guntur");
  await weather.getByRole("button", { name: "Save location" }).click();
  await expect(weather.getByText("Guntur", { exact: true })).toBeVisible();
  await expect(weather.getByText(/^-?\d+°C$/)).toBeVisible({ timeout: 12_000 });
  await expect(weather.getByText(/% humidity$/)).toBeVisible();
  if (process.env.INVENTORY_VERIFY_LIVE_WEATHER) console.log(`${info.project.name || "Chromium"} real MET Norway reading: ${await weather.innerText()}`);
  if (process.env.INVENTORY_TEST_SCREENSHOTS) await page.screenshot({ path: `qa/inventory-${info.project.name || "desktop"}.png` });
  if (info.project.use.browserName === "chromium" || !info.project.use.browserName) {
    const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(report.violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.target) }))).toEqual([]);
  }
  await page.unrouteAll();
  await page.route("**/api/weather", route => route.fulfill({ status: 503, json: { error: "Weather is temporarily unavailable." } }));
  await page.reload();
  await expect(weather.getByText("Weather is temporarily unavailable.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add item", exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("retired ordering paths and non-local inventory writes are blocked", async ({ request, baseURL }) => {
  for (const path of ["/cart", "/checkout", "/shop", "/order-confirmation"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  for (const path of ["/api/orders", "/api/requests", "/api/staff"]) {
    expect((await request.post(path, { data: {} })).status(), path).toBe(410);
  }
  expect((await request.get("/api/inventory", { headers: { Host: "shop.example" } })).status()).toBe(403);
  expect((await request.post("/api/inventory", { data: { action: "supplier", phone: "" } })).status()).toBe(403);
  expect((await request.post("/api/inventory", { headers: { Origin: "https://shop.example" }, data: {} })).status()).toBe(403);
  expect((await request.post("/api/inventory", { headers: { Origin: baseURL! }, data: { action: "count", id: 1, revision: 0, quantity: -1 } })).status()).toBe(400);
});

test("stock surfaces and editor pass the axe accessibility check", async ({ page }, info) => {
  test.skip(Boolean(info.project.use.browserName && info.project.use.browserName !== "chromium"), "Axe runs in the Chromium profiles.");
  const analyze = async () => {
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(result.violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.target) }))).toEqual([]);
  };
  for (const view of ["inventory", "daily", "purchase", "printing"]) {
    await page.goto(`/?view=${view}`);
    await expect(page.getByRole("button", { name: "Add item", exact: true })).toBeEnabled();
    await analyze();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Add an item" })).toBeVisible();
  await analyze();
});

test("the 3D stockroom moves, pauses, replays and falls back after a failed load", async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } });
  });
  await page.goto("/");
  const art = page.locator(".inv-motion-art");
  const poster = art.locator("img");
  const play = page.getByRole("button", { name: "Play 3D scene" });
  const pause = page.getByRole("button", { name: "Pause 3D scene" });
  const canvas = art.locator(".inv-motion-ready canvas");
  await expect.poll(() => poster.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(canvas).toHaveCount(0);
  const canRender = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  });
  if (canRender) {
    const model = page.waitForResponse(response => response.url().endsWith("/stockroom.glb.gz"));
    await play.click();
    expect((await model).headers()["content-encoding"]).toBe("gzip");
    await expect(canvas).toBeVisible();
    await expect(art.locator(".inv-motion-ready")).toHaveCSS("opacity", "1");
    const firstFrame = await art.screenshot();
    await expect.poll(async () => (await art.screenshot()).equals(firstFrame)).toBe(false);
    await pause.click();
    const resume = page.getByRole("button", { name: "Resume 3D scene" });
    await expect(resume).toBeVisible();
    await expect.poll(async () => (await art.screenshot()).equals(await art.screenshot())).toBe(true);
    if (process.env.INVENTORY_TEST_SCREENSHOTS) await page.screenshot({ path: `qa/inventory-motion-${info.project.name || "chromium"}.png` });
    await resume.click();
    const replay = page.getByRole("button", { name: "Replay 3D scene" });
    await expect(replay).toBeVisible({ timeout: 12_000 });
    await replay.click();
    await expect(pause).toBeVisible();
  } else {
    await play.click();
    await expect(page.getByText("Showing the stockroom still image.")).toBeAttached();
    await expect(canvas).toHaveCount(0);
  }

  await page.route("**/stockroom.glb.gz", route => route.abort());
  await page.reload();
  await play.click();
  await expect(page.getByText("Showing the stockroom still image.")).toBeAttached();
  await expect(poster).toHaveCSS("opacity", "1");
  await expect(page.getByRole("button", { name: "Add item" })).toBeEnabled();
});

test("reduced motion shows the locally bundled poster without requesting WebGL assets", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const requests: string[] = [];
  page.on("request", request => { if (request.url().endsWith("/stockroom.glb.gz")) requests.push(request.url()); });
  await page.goto("/");
  const poster = page.locator(".inv-motion-poster");
  await expect.poll(() => poster.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Add item" })).toBeEnabled();
  await expect(page.getByRole("button", { name: /3D scene/ })).toHaveCount(0);
  await expect(page.locator(".inv-motion canvas")).toHaveCount(0);
  expect(requests).toEqual([]);
});
