import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { exportInventory } from "../../lib/admin";
import { demoData } from "../../lib/demo";

test("keyboard search and the mobile menu retain their focus targets", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open menu" });
  await menu.click();
  const primary = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(primary).toBeVisible();
  await primary.getByRole("link", { name: "About Us" }).focus();
  await page.keyboard.press("Escape");
  await expect(primary).toBeHidden();
  await expect(menu).toBeFocused();
  const search = page.getByRole("searchbox", { name: "Search" });
  await search.fill("Sangam Milk");
  const first = page.locator(".suggestions a").first();
  await expect(first).toBeVisible();
  await search.press("ArrowDown");
  await expect(first).toBeFocused();
  await first.press("Escape");
  await expect(search).toBeFocused();
  await expect(first).toHaveCount(0);
  await search.fill("Sangam Mil");
  await expect(first).toBeVisible();
  await search.press("ArrowDown");
  await first.press("Enter");
  await expect(page).toHaveURL(/\/product\/sangam-milk$/);
});

test("price filters constrain offered packs and cart totals preserve line order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/departments/beverages");
  const toggle = page.getByRole("button", { name: "Filters", exact: true });
  const maximum = page.getByLabel("Maximum price (₹)");
  await expect(maximum).toBeHidden();
  await toggle.click();
  await maximum.fill("25");
  await page.getByLabel(/Sort by/).selectOption("low");
  await toggle.click();
  const card = page.locator(".product-card").filter({ has: page.getByRole("heading", { name: "Thums Up", exact: true }) });
  await expect(card.locator(".fixed-pack")).toContainText("250 ml");
  await expect(card.locator(".price-row strong")).toHaveText("₹20");
  await card.getByRole("button", { name: "Add to Cart" }).click();
  await card.getByRole("heading", { name: "Thums Up" }).getByRole("link").click();
  const detail = page.locator(".product-detail");
  await detail.getByLabel(/Pack size/).selectOption("THUMS-UP-3");
  await detail.getByRole("button", { name: "Add to Cart" }).click();
  await page.locator(".header-cart").click();
  const rows = page.locator(".cart-row");
  await expect(rows).toHaveCount(2);
  await rows.first().getByRole("button", { name: "Increase quantity" }).click();
  await expect(rows.first()).toContainText("250 ml");
  await expect(rows.first().locator(".cart-line-total strong")).toHaveText("₹40");
  await expect(rows.last().locator(".cart-line-total strong")).toHaveText("₹95");
  await expect(page.locator(".grand-total")).toContainText("₹135");
  await rows.last().getByRole("button", { name: "Remove Thums Up" }).click();
  await expect(page.locator(".grand-total")).toContainText("₹40");
  await page.getByRole("link", { name: "Checkout", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Shop pickup" })).toBeChecked();
  await expect(page.locator(".grand-total")).toContainText("₹40");
  await page.getByRole("button", { name: "Submit order request" }).click();
  await expect(page.getByRole("heading", { name: "Order request recorded" })).toBeVisible();
});

test("cart recovers intact entries from old or partially malformed browser storage", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("smart-store-demo-cart", JSON.stringify([
      null, { sku: "THUMS-UP-1", quantity: 2 }, { sku: "THUMS-UP-1", quantity: 99 }, { sku: "INVALID", quantity: -1 }
    ]));
    localStorage.setItem("smart-store-language", JSON.stringify("invalid"));
  });
  await page.goto("/cart");
  await expect(page.locator(".cart-row")).toHaveCount(1);
  await expect(page.locator(".grand-total")).toContainText("₹40");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a long search and featured pack artwork fit the smallest mobile layout", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/search?q=${"W".repeat(100)}`);
  await expect(page.getByRole("heading", { name: "No matching results" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expect(page.getByRole("navigation", { name: "Quick navigation" }).getByRole("link", { name: "Products" })).toHaveAttribute("aria-current", "location");
  await page.goto("/shop");
  const card = page.locator(".product-card").first();
  const add = card.getByRole("button", { name: "Add to Cart" });
  expect(await add.evaluate(button => button.clientWidth)).toBeGreaterThanOrEqual(112);
  expect(await add.evaluate(button => button.scrollWidth)).toBeLessThanOrEqual(await add.evaluate(button => button.clientWidth));
  if (process.env.STORE_TEST_SCREENSHOTS) await card.screenshot({ path: "qa/audit-mobile-pack-controls.png", animations: "disabled" });
  await page.goto("/product/thums-up");
  await expect(page.locator(".product-detail .pack-illustration img")).toHaveCSS("object-fit", "contain");
});

test("production documents use a fresh script nonce and the API disables caching", async ({ page }) => {
  const first = await page.goto("/");
  const policy = first?.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("frame-ancestors 'none'");
  if (!policy.includes("'strict-dynamic'")) return;
  const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  expect(await page.locator("script[nonce]").first().evaluate((script: HTMLScriptElement) => script.nonce)).toBe(nonce);
  const second = await page.reload();
  expect(second?.headers()["content-security-policy"]).not.toBe(policy);
  await page.getByRole("searchbox", { name: "Search" }).fill("milk");
  await expect(page.locator(".suggestions a").first()).toBeVisible();
  const api = await page.request.post("/api/orders", { data: {} });
  expect(api.headers()["cache-control"]).toBe("no-store");
});

test("staff can export stock, import a change and sign out", async ({ page }) => {
  await page.goto("/admin/inventory");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  const exportEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await exportEvent;
  expect(download.suggestedFilename()).toBe("inventory.csv");
  expect(await readFile(await download.path(), "utf8")).toContain("THUMS-UP-3");
  const product = demoData.products.find(item => item.id === "thums-up")!;
  const changed = { ...product, variants: product.variants.map(variant => ({ ...variant, stock: 3 })) };
  await page.getByLabel("Import CSV").setInputFiles({ name: "stock.csv", mimeType: "text/csv", buffer: Buffer.from(exportInventory([changed])) });
  await expect(page.getByRole("status").getByText("Saved.")).toBeVisible();
  await page.getByLabel("Search by product, brand or SKU").fill("Thums Up");
  await expect(page.locator("summary").filter({ hasText: "9 in stock" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("print rates apply colour, paper size and odd duplex sheet counts", async ({ page }) => {
  await page.goto("/admin/printing");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  await page.getByLabel("Charge double-sided prints per physical sheet").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").getByText("Saved.")).toBeVisible();
  await page.goto("/services/printing/xerox");
  await page.getByLabel("Paper size").selectOption("a3");
  await page.getByLabel("Colour mode").selectOption("true");
  await page.getByLabel("Pages per original").fill("5");
  await page.getByLabel("Copies").fill("2");
  await expect(page.locator(".estimate")).toHaveText("₹200");
  await page.getByLabel("Sides").selectOption("true");
  await expect(page.locator(".estimate")).toHaveText("₹120");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("heading", { name: "Service request recorded" })).toBeVisible();
});
