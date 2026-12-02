import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminSections } from "../../lib/admin";
import { rupees } from "../../lib/business";
import { demoData } from "../../lib/demo";
import { departments } from "../../lib/departments";

const products = demoData.products.filter(product => product.active);
const services = demoData.services.filter(service => service.active);
const detailPath = (id: string) => `/product/${id}`;
const servicePath = (service: typeof services[number]) => `/services/${service.group}/${service.id}`;
const categories = [...new Set(products.map(product => `/departments/${product.department}/${encodeURIComponent(product.subcategory)}`))];
const core = ["/", "/shop", "/departments", "/search", "/cart", "/checkout", "/services", "/services/printing", "/services/online",
  "/about", "/contact", "/privacy", "/terms", "/delivery-refunds", "/order-confirmation", "/service-confirmation"];
const staff = ["/admin/login", "/admin", ...adminSections.map(section => `/admin/${section}`)];
const nonProducts = [...core, ...departments.map(dept => `/departments/${dept.id}`), ...categories, ...services.map(servicePath), ...staff];
const internalPaths = new Set([...nonProducts, ...products.map(product => detailPath(product.id))]);
const assets = new Set<string>();
const viewportCases = [{ name: "desktop", width: 1440, height: 900 }, { name: "mobile", width: 390, height: 844 }];
const screenshotPaths = new Map([
  ["/", "home"], ["/shop", "shop"], ["/departments/beverages", "department"], ["/services/printing/xerox", "printing"],
  ["/services/online/bill-assistance", "online"], ["/admin", "staff"], ["/contact", "contact"]
]);

async function visit(page: Page, path: string) {
  const errors: string[] = [];
  const track = (error: Error) => errors.push(error.message);
  page.on("pageerror", track);
  try {
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("main h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const result = await page.evaluate(async () => {
      const images = Array.from(document.images);
      for (const img of images) img.loading = "eager";
      await Promise.allSettled(images.map(img => img.decode()));
      const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"));
      return {
        pageWidth: document.documentElement.scrollWidth,
        images: images.map(img => ({ src: img.currentSrc, width: img.naturalWidth })),
        badFragments: links.filter(a => a.origin === location.origin && a.hash && a.pathname === location.pathname &&
          !document.getElementById(decodeURIComponent(a.hash.slice(1)))).map(a => a.href),
        links: links.filter(a => a.origin === location.origin).map(a => a.pathname)
      };
    });
    expect(result.pageWidth, `${path}: horizontal overflow`).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(result.images.filter(img => !img.width), `${path}: missing images`).toEqual([]);
    expect(result.badFragments, `${path}: anchors without targets`).toEqual([]);
    expect([...new Set(result.links.filter(link => !internalPaths.has(link)))], `${path}: uncatalogued internal links`).toEqual([]);
    expect(errors, `${path}: uncaught browser errors`).toEqual([]);
    result.images.forEach(image => assets.add(image.src));
  } finally {
    page.off("pageerror", track);
  }
}

test.describe.configure({ mode: "parallel" });
for (const { name, width, height } of viewportCases) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, isMobile: name === "mobile", hasTouch: name === "mobile" });
    test("opens every non-product screen and verifies links, images and layout", async ({ page }) => {
      test.setTimeout(210_000);
      await page.addInitScript(() => sessionStorage.setItem("smart-store-demo-staff", "yes"));
      for (const path of nonProducts) {
        await test.step(path, async () => {
          await visit(page, path);
          const screenshot = screenshotPaths.get(path);
          if (screenshot && process.env.STORE_TEST_SCREENSHOTS) {
            await page.screenshot({ path: `qa/audit-${name}-${screenshot}.png`, animations: "disabled" });
          }
        });
      }
      console.log(`${name}: ${nonProducts.length} non-product and ${products.length} product routes in the audit matrix, ${assets.size} distinct images on non-product routes`);
    });

    for (let start = 0; start < products.length; start += 32) {
      const batch = products.slice(start, start + 32);
      test(`opens product pages and tests SKU controls ${start + 1}–${start + batch.length}`, async ({ page }) => {
        test.setTimeout(180_000);
        const details = page.locator(".product-detail");
        const add = details.getByRole("button", { name: "Add to Cart" });
        for (const product of batch) await test.step(product.id, async () => {
          await visit(page, detailPath(product.id));
          await expect(details.getByRole("heading", { level: 1 })).toHaveText(product.name.en);
          const select = details.getByRole("combobox", { name: /Pack size/ });
          for (const variant of product.variants.filter(item => item.active)) {
            if (await select.count()) await select.selectOption(variant.sku);
            await expect(details.locator(".price-row strong")).toHaveText(rupees(variant.price));
            if (!variant.stock) { await expect(add).toBeDisabled(); continue; }
            await add.click();
            await expect(details.locator(".product-feedback")).toHaveText("Added to cart");
            const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("smart-store-demo-cart") ?? "[]"));
            expect(cart, variant.sku).toEqual([{ sku: variant.sku, quantity: 1 }]);
            await page.evaluate(() => {
              localStorage.removeItem("smart-store-demo-cart");
              window.dispatchEvent(new Event("smart-general-store-update"));
            });
          }
        });
      });
    }

    test("submits every service form and records the matching scope", async ({ page }) => {
      test.setTimeout(140_000);
      for (const service of services) await test.step(service.id, async () => {
        await page.goto(servicePath(service));
        await page.locator('input[name="visit"]').fill("2026-12-12T10:30");
        await page.getByRole("button", { name: "Submit request" }).click();
        await expect(page.getByRole("heading", { name: "Service request recorded" })).toBeVisible();
        const entry = await page.evaluate(() => JSON.parse(localStorage.getItem("smart-store-demo-v1") ?? "{}").requests?.[0]);
        expect(entry).toMatchObject({ service: service.id, group: service.group, status: "requested", visit: "2026-12-12T10:30" });
      });
    });

    test("audits accessibility on distinct public and staff layouts", async ({ page }) => {
      test.setTimeout(160_000);
      await page.addInitScript(() => sessionStorage.setItem("smart-store-demo-staff", "yes"));
      for (const path of ["/", "/shop", "/departments", "/departments/beverages", "/product/thums-up", "/cart", "/checkout",
        "/services", "/services/printing/xerox", "/services/printing/poster-printing", "/services/online/bill-assistance", "/contact", "/privacy",
        "/admin", "/admin/login", "/admin/products", "/admin/printing", "/admin/settings"]) {
        await page.goto(path);
        await expect(page.locator("main h1")).toBeVisible();
        await page.evaluate(() => document.fonts.ready.then(() => true));
        const report = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect.soft(report.violations.map(entry => ({ rule: entry.id, elements: entry.nodes.map(node => node.target) })), path).toEqual([]);
      }
    });
  });
}
