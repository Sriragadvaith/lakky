import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("search, pick a variant, persist a cart and submit one demo order", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Everything You Need. All Under One Roof." })).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Search" });
  await search.fill("Sangam milk");
  await expect(page.locator(".suggestions").getByText("Sangam Milk")).toBeVisible();
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "Sangam Milk" })).toBeVisible();
  await search.fill("thumbs up");
  await search.press("Enter");
  await page.getByRole("heading", { name: "Thums Up" }).getByRole("link").click();
  await expect(page).toHaveURL(/\/product\/thums-up$/);
  const details = page.locator(".product-detail");
  await details.getByLabel("Pack size").selectOption("THUMS-UP-3");
  await expect(details.getByText("₹95", { exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Increase quantity" }).click();
  await details.getByRole("button", { name: "Add to Cart" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added to cart" })).toBeVisible();
  await page.getByRole("link", { name: "Cart 2", exact: true }).first().click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.reload();
  await expect(page.getByText("2 L · ₹95")).toBeVisible();
  await expect(page.getByText("₹190").first()).toBeVisible();
  await page.getByRole("button", { name: "Decrease quantity" }).click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.getByRole("radio", { name: "Local delivery" }).check();
  await expect(page.getByText("₹125")).toBeVisible();
  await expect(page.getByLabel("Mobile number")).not.toBeEditable();
  await page.getByRole("button", { name: "Submit order request" }).dblclick();
  await expect(page.getByRole("heading", { name: "Order request recorded" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Share request on WhatsApp" })).toHaveCount(0);
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  await expect(page.locator("summary").filter({ hasText: "DEMO-" })).toHaveCount(1);
  await page.locator("summary").filter({ hasText: "DEMO-" }).click();
  await page.getByRole("button", { name: "Confirmed", exact: true }).click();
  await expect(page.locator("summary").filter({ hasText: "Confirmed" })).toBeVisible();
});

test("printing estimate and enquiry work without collecting files or phone details", async ({ page }) => {
  await page.goto("/services/printing/xerox");
  await page.getByLabel("Pages per original").fill("5");
  await page.getByLabel("Copies").fill("2");
  await page.getByLabel("Sides").selectOption("true");
  await expect(page.locator(".estimate")).toHaveText("₹20");
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("heading", { name: "Service request recorded" })).toBeVisible();
  await page.goto("/search?q=current%20bill");
  await page.getByRole("link", { name: "Electricity bill assistance" }).click();
  await expect(page.getByRole("heading", { name: "Electricity bill assistance" })).toBeVisible();
  await page.getByRole("button", { name: "Switch to Telugu" }).click();
  await expect(page.getByRole("heading", { name: "విద్యుత్ బిల్లు సహాయం" })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "te");
});

test("staff can edit a variant, add a product and update store settings", async ({ page }) => {
  await page.goto("/admin/products");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  await page.getByRole("button", { name: "Add product" }).click();
  const editor = page.locator(".admin-page .panel > form").first();
  await editor.getByLabel("Product URL ID").fill("cumin");
  await editor.getByLabel("English product name").fill("Cumin");
  await editor.getByLabel("Telugu product name").fill("జీలకర్ర");
  await editor.getByLabel("Brand", { exact: true }).fill("Kirana");
  await editor.getByLabel("Category", { exact: true }).fill("Spices");
  await editor.getByLabel("SKU", { exact: true }).fill("CUMIN-1");
  await editor.getByLabel("Pack size").fill("100 g");
  await editor.getByLabel("Selling price (paise)").fill("4000");
  await editor.getByLabel("Stock", { exact: true }).fill("10");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").getByText("Saved.")).toBeVisible();
  await page.getByLabel("Search by product, brand or SKU").fill("CUMIN");
  const cumin = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Cumin" }) });
  await cumin.locator("summary").click();
  await cumin.getByLabel("Selling price (paise)").fill("4200");
  await cumin.getByLabel("Stock", { exact: true }).fill("8");
  await cumin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("summary").filter({ hasText: "8 in stock" })).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByLabel("Shop name (English)").fill("Neighbourhood Sample Shop");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("link", { name: /Neighbourhood Sample Shop/ }).first()).toBeVisible();
  await page.goto("/search?q=cumin");
  const product = page.locator("article").filter({ has: page.getByRole("heading", { name: "Cumin" }) });
  await expect(product.getByText("₹42")).toBeVisible();
});

test("responsive poster and navigation work at six viewport widths", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("img", { name: /Illustrated miniature/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "View in 3D" })).toHaveCount(0);
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole("link", { name: "Explore Products" })).toBeVisible();
    if (process.env.STORE_TEST_SCREENSHOTS && [390, 1440].includes(width)) {
      await page.screenshot({ path: `qa/home-${width}.png`, fullPage: true, animations: "disabled" });
    }
  }
  await page.getByRole("link", { name: "View all departments" }).first().click();
  await expect(page.locator(".directory-grid a")).toHaveCount(10);
  await expect(page.getByRole("link", { name: "Sangam Dairy", exact: true }).first()).toBeVisible();
});

test("supported WebGL renders the live scene and its keyboard-accessible hotspots", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    let drawn = 0;
    const original = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args: Parameters<typeof original>) {
      drawn++;
      return original.apply(this, args);
    };
    Object.defineProperty(window, "instancedDraws", { get: () => drawn });
  });
  const draws = () => page.evaluate(() => (window as Window & { instancedDraws?: number }).instancedDraws ?? 0);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "View in 3D" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "View in 3D" }).click();
  const canvas = page.locator(".live-scene.ready canvas");
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect.poll(draws).toBeGreaterThan(0);
  await expect.poll(async () => {
    const initial = await draws();
    await new Promise(resolve => setTimeout(resolve, 250));
    return (await draws()) - initial;
  }, { timeout: 12_000 }).toBe(0);
  const baseline = await draws();
  const area = (await canvas.boundingBox())!;
  await page.mouse.move(area.x + area.width * .70, area.y + area.height * .23);
  await expect.poll(draws).toBeGreaterThan(baseline);
  expect(await page.locator(".scene-hotspots a").evaluateAll(links => links.every(link => {
    const box = link.getBoundingClientRect();
    const stage = link.parentElement!.getBoundingClientRect();
    return box.left >= stage.left && box.right <= stage.right && box.top >= stage.top && box.bottom <= stage.bottom;
  }))).toBe(true);
  if (process.env.STORE_TEST_SCREENSHOTS) await page.screenshot({ path: "qa/home-live-3d.png", animations: "disabled" });
  await page.getByRole("button", { name: "Pause scene" }).click();
  await expect(page.getByRole("button", { name: "Resume scene" })).toBeVisible();
  const hotspot = page.locator(".scene-hotspots").getByRole("link", { name: "Sangam Dairy" });
  await hotspot.focus();
  await hotspot.press("Enter");
  await expect(page.getByRole("heading", { name: "Sangam Dairy", exact: true })).toBeVisible();
});

test("empty cart, stock limits, unavailable WebGL and demo API restrictions", async ({ page, request }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type === "webgl2" ? null : Reflect.apply(original, this, [type, options]);
    } as typeof original;
  });
  await page.goto("/");
  await expect(page.getByRole("img", { name: /Illustrated miniature/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "View in 3D" })).toHaveCount(0);
  await page.goto("/cart");
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
  await page.goto("/product/highlighter");
  await expect(page.getByRole("button", { name: "Add to Cart" }).first()).toBeDisabled();
  await page.goto("/order-confirmation?reference=DEMO-FFFFFFFF");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect((await request.post("/api/orders", { data: {} })).status()).toBe(404);
  expect((await request.post("/api/requests", { data: {} })).status()).toBe(404);
  expect((await request.get("/api/staff/files?reference=SRV-0000000000000000")).status()).toBe(403);
});

test("mobile poster loads over throttled 4G without loading WebGL", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750, connectionType: "cellular4g"
  });
  await page.addInitScript(() => {
    const metrics = { lcp: 0, shifts: 0 };
    Object.defineProperty(window, "storeTestMetrics", { value: metrics });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries()) metrics.lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver(entries => {
      for (const entry of entries.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) metrics.shifts += shift.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  const poster = page.getByRole("img", { name: /Illustrated miniature/ });
  await expect(poster).toBeVisible();
  await expect.poll(() => poster.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await poster.evaluate(image => (image as HTMLImageElement).currentSrc)).toContain("poster-mobile-v2.webp");
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as Window & { storeTestMetrics?: { lcp: number } }).storeTestMetrics?.lcp ?? 0)).toBeGreaterThan(0);
  const metrics = await page.evaluate(() => (window as Window & { storeTestMetrics?: { lcp: number; shifts: number } }).storeTestMetrics);
  console.log(`Emulated mobile LCP: ${Math.round(metrics?.lcp ?? 0)} ms; cumulative shifts: ${(metrics?.shifts ?? 0).toFixed(3)}`);
});

test("axe reports no WCAG A or AA violations on the storefront and printing form", async ({ page }) => {
  for (const [url, width] of [["/", 1440], ["/", 390], ["/services/printing/xerox", 390]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations.map(entry => ({ id: entry.id, nodes: entry.nodes.map(node => node.target) })), `${url} at ${width}px`).toEqual([]);
  }
});

test("every department can be opened and unavailable images get an illustration", async ({ page }) => {
  await page.goto("/departments");
  const links = await page.locator(".directory-grid a").evaluateAll(items => items.map(item => (item as HTMLAnchorElement).pathname));
  expect(links).toHaveLength(10);
  for (const path of links) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.goto("/admin/products");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  await page.getByLabel("Search by product, brand or SKU").fill("Sangam Milk");
  const milk = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Sangam Milk" }) });
  await milk.locator("summary").click();
  await milk.getByLabel("Photo URL").fill("/missing-file.webp");
  await milk.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").getByText("Saved.")).toBeVisible();
  await page.route("**/missing-file.webp", route => route.abort("failed"));
  await page.goto("/product/sangam-milk");
  await expect(page.locator(".product-detail .product-art img")).toHaveAttribute("src", "/art/dairy.webp");
});

test("poster pricing and options update from the staff printing settings", async ({ page }) => {
  await page.goto("/admin/printing");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  await page.getByLabel("A2 poster price (paise)").fill("8000");
  await page.getByLabel("Offer black-and-white poster printing").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").getByText("Saved.")).toBeVisible();
  await page.goto("/services/printing/poster-printing");
  await page.getByLabel("Poster dimensions").selectOption("A2");
  await page.getByLabel("Quantity").fill("2");
  await page.getByLabel("Colour mode").selectOption("false");
  await expect(page.locator(".estimate")).toHaveText("₹160");
  await page.getByRole("combobox", { name: /^Design/ }).selectOption("custom");
  await expect(page.locator(".estimate")).toHaveText("—");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("heading", { name: "Service request recorded" })).toBeVisible();
});
