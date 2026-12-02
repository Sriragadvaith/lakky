import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID, createHash } from "node:crypto";
import { rupees } from "../../lib/business";
import { printingFilesMax, productSchema, settingsSchema, type Order } from "../../lib/model";

const env = process.env;
const origin = new URL(env.STAGING_APP_URL!).origin;
const dbUrl = new URL(env.STAGING_SUPABASE_URL!).origin;
const qaPhone = env.STAGING_QA_PHONE!;
const headers = { Origin: origin };
const client = () => createClient(dbUrl, env.STAGING_PUBLISHABLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});
const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

async function signIn(db: ReturnType<typeof client>, user: "ADMIN" | "CUSTOMER") {
  const result = await db.auth.signInWithPassword({
    email: env[`STAGING_${user}_EMAIL`]!, password: env[`STAGING_${user}_PASSWORD`]!
  });
  expect(Boolean(result.data.session), `${user} must authenticate against the authorized staging tenant`).toBe(true);
  return result.data.session!;
}

async function staffLogin(page: Page) {
  await page.context().addCookies([{ name: "store-language", value: "en", url: origin }]);
  await page.goto("/admin/login");
  await page.getByLabel(/email/i).fill(env.STAGING_ADMIN_EMAIL!);
  await page.getByLabel(/password/i).fill(env.STAGING_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/?$/);
}

function testPdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>"
  ];
  let body = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f \n"];
  objects.forEach((object, idx) => {
    offsets.push(`${body.length.toString().padStart(10, "0")} 00000 n \n`);
    body += `${idx + 1} 0 obj\n${object}\nendobj\n`;
  });
  return Buffer.from(`${body}xref\n0 ${offsets.length}\n${offsets.join("")}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`);
}

test("hosted Auth, protected browser sessions and database roles", async ({ page, request }) => {
  await page.context().addCookies([{ name: "store-language", value: "en", url: origin }]);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await request.get("/api/staff/files?reference=SRV-0000000000000000")).status()).toBe(403);
  const anon = client();
  const shopper = client();
  await signIn(shopper, "CUSTOMER");
  expect(Boolean((await anon.from("public_products").select("id").eq("id", env.STAGING_PRODUCT_ID!).single()).data)).toBe(true);
  expect((await anon.from("orders").select("id").limit(1)).data?.length ?? 0).toBe(0);
  expect((await shopper.from("orders").select("id").limit(1)).data?.length ?? 0).toBe(0);
  expect(Boolean((await shopper.rpc("place_checked_order", { submission: {}, expected: {} })).error)).toBe(true);
  await page.getByLabel(/email/i).fill(env.STAGING_CUSTOMER_EMAIL!);
  await page.getByLabel(/password/i).fill(env.STAGING_CUSTOMER_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await staffLogin(page);
  await page.goto("/admin/orders");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Orders", exact: true })).toBeVisible();
  const authCookies = (await page.context().cookies()).filter(cookie => cookie.name.startsWith("sb-"));
  expect(authCookies.length).toBeGreaterThan(0);
  expect(authCookies.every(cookie => cookie.httpOnly && (origin.startsWith("http://") || cookie.secure))).toBe(true);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("an expired, revoked hosted staff session cannot reopen the admin dashboard", async ({ page }) => {
  const staff = client();
  const probe = await signIn(staff, "ADMIN");
  await staff.auth.signOut({ scope: "local" });
  test.skip(probe.expires_in > 120, "Set the authorized staging tenant JWT lifetime to 120 seconds or less for the expiry check.");
  test.setTimeout(180_000);
  await staffLogin(page);
  const credentials = (await page.context().cookies()).filter(cookie => cookie.name.startsWith("sb-"));
  expect(credentials.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await new Promise(resolve => setTimeout(resolve, (probe.expires_in + 2) * 1000));
  await page.context().addCookies(credentials);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

for (const method of ["pickup", "delivery"] as const) test(`hosted ${method} quote, idempotency and configured WhatsApp URL`, async ({ request }) => {
  const anon = client();
  const staff = client();
  const shopper = client();
  await signIn(staff, "ADMIN");
  await signIn(shopper, "CUSTOMER");
  const settingsRow = await anon.from("shop_settings").select("data").eq("id", "main").single();
  const settings = settingsSchema.parse(settingsRow.data?.data);
  expect(settings.open).toBe(true);
  test.skip(method === "delivery" && (!settings.delivery || !settings.cod), "Staging shop has no cash-on-delivery option.");
  const item = await anon.from("public_products").select("data").eq("id", env.STAGING_PRODUCT_ID!).single();
  const variant = productSchema.parse(item.data?.data).variants.find(candidate => candidate.sku === env.STAGING_SKU && candidate.active);
  if (!variant || !variant.stock) throw new Error("The dedicated staging SKU must have available stock.");
  const address = method === "delivery" ? env.STAGING_QA_ADDRESS : "";
  if (method === "delivery" && !address) throw new Error("Set STAGING_QA_ADDRESS to a non-sensitive staging delivery address.");
  const input = { key: randomUUID(), lines: [{ sku: variant.sku, quantity: 1 }], method,
    payment: method === "pickup" ? "at-shop" : "cod", address: address!, name: "Staging QA order", phone: qaPhone, notes: "Staging QA only" };
  const fee = method === "delivery" ? settings.deliveryFee : 0;
  const quote = { total: variant.price + fee, deliveryFee: fee, lines: [{ sku: variant.sku, unitPrice: variant.price }] };
  let order: Order | undefined;
  try {
    const changed = await request.post("/api/orders", { headers, data: { request: input, quote: { ...quote, total: quote.total + 1 } } });
    expect(changed.status()).toBe(409);
    expect((await changed.json()).error).toBe("priceChanged");
    const result = await request.post("/api/orders", { headers, data: { request: input, quote } });
    expect(result.status()).toBe(200);
    const data = await result.json() as { order: Order; link: string };
    order = data.order;
    expect(order).toMatchObject({ method, subtotal: variant.price, fee, total: quote.total, lines: [{ sku: variant.sku, price: variant.price, quantity: 1 }] });
    expect((await staff.from("orders").select("id").eq("reference", order.reference)).data?.length).toBe(1);
    expect((await shopper.from("orders").select("id").eq("reference", order.reference)).data?.length).toBe(0);
    expect((await anon.from("orders").select("id").eq("reference", order.reference)).data?.length ?? 0).toBe(0);
    expect(Boolean(data.link), "The configured shop must generate a WhatsApp link.").toBe(true);
    const link = new URL(data.link);
    const digits = env.STAGING_WHATSAPP_NUMBER!.replace(/\D/g, "");
    const expectedPhone = digits.length === 10 ? `91${digits}` : digits;
    expect(link.origin).toBe("https://wa.me");
    expect(Boolean(/^91[6-9]\d{9}$/.test(expectedPhone) && link.pathname === `/${expectedPhone}`),
      "The WhatsApp destination must match the configured shop number.").toBe(true);
    const text = link.searchParams.get("text")?.split("\n") ?? [];
    const fields = [`${settings.name} order request ${order.reference}`, `Customer: ${input.name}`,
      `1 × ${order.lines[0].name} (${variant.size}) @ ${rupees(variant.price)} each`, `Subtotal: ${rupees(variant.price)}`,
      `Delivery: ${rupees(fee)}`, `Total: ${rupees(quote.total)}`,
      method === "delivery" ? `Delivery address: ${address}` : "Shop pickup", `Instructions: ${input.notes}`];
    expect(fields.every(field => text.includes(field)), "The decoded message must contain the checkout snapshot.").toBe(true);
    const replay = await request.post("/api/orders", { headers, data: { request: input, quote } });
    expect(replay.status()).toBe(200);
    expect((await replay.json()).order.reference).toBe(order.reference);
  } finally {
    if (order) expect(Boolean((await staff.rpc("change_order_status", { order_ref: order.reference, next_status: "cancelled" })).error)).toBe(false);
  }
});

test("real private upload, access control, signed expiry and deletion", async ({ page, request }) => {
  await page.context().addCookies([{ name: "store-language", value: "en", url: origin }]);
  const source = testPdf();
  const input = () => ({ key: randomUUID(), service: "xerox", name: "Staging QA printing", phone: qaPhone, visit: "", notes: "",
    spec: { size: "a4", pages: 1, copies: 1, colour: false, duplex: false } });
  const submit = (buffer: Buffer, name: string) => request.post("/api/requests", { headers, multipart: {
    request: JSON.stringify(input()), file: { name, mimeType: "application/pdf", buffer }
  }});
  await page.goto("/services/printing/xerox");
  await expect(page.locator('input[type="file"]'), "Enable private uploads in the authorized staging shop.").toBeVisible();
  expect((await submit(Buffer.from("invalid PDF"), "wrong.pdf")).status()).toBe(400);
  expect((await submit(Buffer.alloc(printingFilesMax + 1), "too-large.pdf")).status()).toBeGreaterThanOrEqual(400);
  const saved = await submit(source, "staging-qa.pdf");
  expect(saved.status()).toBe(200);
  const { reference } = await saved.json();
  const url = `/api/staff/files?reference=${encodeURIComponent(reference)}`;
  await staffLogin(page);
  try {
    expect((await request.get(url)).status()).toBe(403);
    const secured = await page.request.get(url, { maxRedirects: 0 });
    expect(secured.status()).toBe(307);
    const signed = secured.headers().location;
    expect(new URL(signed).origin).toBe(dbUrl);
    const path = new URL(signed).pathname.replace("/storage/v1/object/sign/", "");
    const publicResponse = await request.get(`${dbUrl}/storage/v1/object/public/${path}`);
    expect(publicResponse.ok()).toBe(false);
    const shopper = await signIn(client(), "CUSTOMER");
    const directResponse = await request.get(`${dbUrl}/storage/v1/object/authenticated/${path}`, {
      headers: { Authorization: `Bearer ${shopper.access_token}`, apikey: env.STAGING_PUBLISHABLE_KEY! }
    });
    expect(directResponse.ok()).toBe(false);
    const file = await request.get(signed);
    expect(file.ok()).toBe(true);
    expect(sha256(await file.body())).toBe(sha256(source));
    await expect.poll(async () => (await request.get(signed, { headers: { "Cache-Control": "no-cache" } })).ok(),
      { timeout: 78_000, intervals: [10_000] }).toBe(false);
  } finally {
    const removed = await page.request.post("/api/staff/files", { headers, multipart: { reference } });
    expect(removed.status()).toBe(200);
    expect((await page.request.get(url)).status()).toBe(404);
  }
});
