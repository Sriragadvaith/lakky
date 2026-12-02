import { expect, test } from "@playwright/test";

test("showroom displays its poster, loads real assets when supported and honours reduced motion", async ({ page }, info) => {
  const mobile = info.project.name.endsWith("-mobile");
  const assets: string[] = [];
  page.on("request", request => { if (/store-v2\.glb\.gz|packaging-v2\.webp/.test(request.url())) assets.push(request.url()); });
  await page.goto("/");
  const poster = page.getByRole("img", { name: /Illustrated miniature/ });
  await expect(poster).toBeVisible();
  await expect.poll(() => poster.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await poster.evaluate(async img => {
    await (img as HTMLImageElement).decode();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  const modelControl = page.getByRole("button", { name: "View in 3D" });
  expect(assets).toEqual([]);
  if (process.env.STORE_TEST_SCREENSHOTS) await page.screenshot({ path: `qa/showroom-${info.project.name}-poster.png` });
  const webgl = !mobile && await page.evaluate(() => Boolean(
    document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true })));
  if (webgl) {
    const started = performance.now();
    const modelResponse = page.waitForResponse(response => response.url().endsWith("/art/showroom/store-v2.glb.gz"));
    await modelControl.click();
    const result = await modelResponse;
    expect(result.status()).toBe(200);
    expect(result.headers()["content-encoding"]).toBe("gzip");
    await expect(page.locator(".live-scene.ready canvas")).toBeVisible({ timeout: 20_000 });
    const startup = Math.round(performance.now() - started);
    await expect(page.locator(".scene-hotspots a")).toHaveCount(7);
    await page.getByRole("button", { name: "Pause scene" }).click();
    await expect(page.getByRole("button", { name: "Resume scene" })).toBeVisible();
    if (process.env.STORE_TEST_SCREENSHOTS) await page.screenshot({ path: `qa/showroom-${info.project.name}-live.png` });
    const hotspot = page.locator(".scene-hotspots").getByRole("link", { name: "Sangam Dairy" });
    await hotspot.focus();
    await hotspot.press("Enter");
    await expect(page).toHaveURL(/sangam-dairy$/);
    console.log(`${info.project.name}: WebGL scene rendered from the compressed GLB in ${startup} ms`);
    await page.goto("/");
    await page.route("**/art/showroom/store-v2.glb.gz", route => route.abort());
    await modelControl.click();
    await expect(page.locator(".live-scene")).toHaveCount(0);
    await expect(poster).toHaveCSS("opacity", "1");
    await page.unroute("**/art/showroom/store-v2.glb.gz");
  } else {
    await expect(modelControl).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);
    console.log(`${info.project.name}: static fallback${mobile ? " for mobile" : " because accelerated WebGL2 is unavailable"}`);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(poster).toBeVisible();
  await expect(modelControl).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(mobile ? 390 : 1440);
});

test("commerce, print enquiries and the staff dashboard work at the configured viewport", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search" });
  await search.fill("Thums Up");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=/);
  await page.getByRole("heading", { name: "Thums Up", exact: true }).getByRole("link").click();
  const product = page.locator(".product-detail");
  await product.getByRole("combobox", { name: /Pack size/ }).selectOption("THUMS-UP-3");
  await product.getByRole("button", { name: "Add to Cart" }).click();
  await page.locator(".header-cart").click();
  await expect(page.locator(".grand-total")).toContainText("₹95");
  await page.getByRole("link", { name: "Checkout", exact: true }).click();
  await page.getByRole("button", { name: "Submit order request" }).click();
  await expect(page.getByRole("heading", { name: "Order request recorded" })).toBeVisible();
  await page.goto("/services/printing/xerox");
  await page.getByLabel("Pages per original").fill("3");
  await page.getByLabel("Copies").fill("2");
  await expect(page.locator(".estimate")).toHaveText("₹12");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("heading", { name: "Service request recorded" })).toBeVisible();
  await page.goto("/admin");
  await page.getByRole("button", { name: "Open demo staff area" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.locator("summary").filter({ hasText: "DEMO-" })).toHaveCount(1);
});

test.describe("without client JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("header search can submit and private forms cannot submit early", async ({ page }) => {
    await page.goto("/");
    const search = page.getByRole("searchbox", { name: "Search" });
    await search.fill("Thums Up");
    await search.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=Thums(?:\+|%20)Up$/);
    await expect(page.getByRole("heading", { name: "Thums Up", exact: true })).toBeVisible();
    await page.goto("/admin/login");
    await expect(page.locator("form.form-section")).toHaveAttribute("method", "post");
    await expect(page.getByRole("button", { name: "Open demo staff area" })).toBeDisabled();
    await page.goto("/services/printing/xerox");
    await expect(page.locator("form.form-section")).toHaveAttribute("method", "post");
    await expect(page.getByLabel("Pages per original")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Submit request" })).toBeDisabled();
  });
});
