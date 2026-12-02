import { strict as assert } from "node:assert";
import { test } from "node:test";
import { exportInventory, importInventory, validateBatch } from "../lib/admin";
import { estimatePrint, matches, nextOrderStatuses, orderMessage, posterOptions, quoteOrder, quoteService, whatsappLink } from "../lib/business";
import { demoData } from "../lib/demo";
import { orderSchema, productSchema, requestSchema, serviceSchema, settingsSchema } from "../lib/model";

test("sample catalogue is valid, unique and supports the requested drink sizes", () => {
  assert.equal(settingsSchema.safeParse(demoData.settings).success, true);
  assert.equal(validateBatch(demoData.products, []), true);
  demoData.products.forEach(product => productSchema.parse(product));
  demoData.services.forEach(service => serviceSchema.parse(service));
  for (const id of ["thums-up", "sprite", "maaza", "limca"]) {
    const product = demoData.products.find(product => product.id === id)!;
    for (const size of ["1 L", "2 L"]) assert(product.variants.some(item => item.size === size));
  }
});
test("search accepts the beverage alias, Telugu text and mixed case", () => {
  assert(matches("THUMBS up", "Thums Up", "thumbs up"));
  assert(matches("సంగం పాలు", "Sangam Milk", "సంగం పాలు"));
  assert(!matches("sprite", "Sangam Milk", "సంగం పాలు"));
});
test("order quote uses variant prices and stock, and verifies delivery policy", () => {
  const { products, settings } = demoData;
  const lines = [{ sku: "THUMS-UP-3", quantity: 2 }];
  const valid = quoteOrder({ lines, method: "delivery" }, products, settings);
  assert.equal(valid?.subtotal, 19000);
  assert.equal(valid?.total, 22000);
  assert.equal(quoteOrder({ lines, method: "delivery" }, products, { ...settings, cod: false }), null);
  assert.equal(quoteOrder({ lines: [{ sku: "THUMS-UP-3", quantity: 99 }], method: "pickup" }, products, settings), null);
  assert.equal(quoteOrder({ lines: [{ sku: "HIGHLIGHTER-1", quantity: 1 }], method: "pickup" }, products, settings), null);
  assert.equal(quoteOrder({ lines: [{ sku: "MISSING", quantity: 1 }], method: "pickup" }, products, settings), null);
  assert.equal(quoteOrder({ lines: [], method: "pickup" }, products, settings), null);
});
test("print estimate distinguishes printed sides and physical sheets", () => {
  const spec = { size: "a3" as const, colour: true, duplex: true, pages: 5, copies: 2 };
  assert.equal(estimatePrint(spec, demoData.rates, 1000), 21000);
  assert.equal(estimatePrint(spec, { ...demoData.rates, duplexBySheet: true }, 1000), 13000);
});
test("poster estimate uses the configured size price or defers a custom design", () => {
  const service = demoData.services.find(service => service.id === "poster-printing")!;
  const rates = { ...demoData.rates, posterA2: 8000, posterMono: true };
  const poster = { dimensions: "A2" as const, paper: "Matte" as const, quantity: 2, colour: false, design: "provided" as const };
  assert.equal(quoteService(service, rates, { poster }), 16000);
  assert.equal(quoteService(service, rates, { poster: { ...poster, design: "custom" } }), null);
  assert.equal(quoteService(service, rates, { poster: { ...poster, dimensions: "A1" } }), 11000);
  assert(posterOptions(rates).mono);
});
test("WhatsApp respects missing configuration and encodes the order snapshot", () => {
  const quote = quoteOrder({ lines: [{ sku: "THUMS-UP-3", quantity: 2 }], method: "delivery" }, demoData.products, demoData.settings)!;
  const message = orderMessage({ ...quote, reference: "SGS-123", method: "delivery", status: "requested", createdAt: "" },
    { name: "Sample Customer", address: "A & B", notes: "sample" }, "Sample");
  assert.equal(whatsappLink(""), null);
  const link = new URL(whatsappLink("+91 9999999999", message)!);
  assert.equal(link.pathname, "/919999999999");
  for (const fragment of ["SGS-123", "2 × Thums Up (2 L) @ ₹95 each", "Subtotal: ₹190", "Delivery: ₹30", "Total: ₹220", "A & B"]) assert(link.searchParams.get("text")?.includes(fragment));
});
test("validates duplicate, fractional and missing-input order lines", () => {
  const base = { key: crypto.randomUUID(), name: "Sample", phone: "9999999999", address: "", notes: "", method: "pickup", payment: "at-shop" };
  assert(orderSchema.safeParse({ ...base, lines: [{ sku: "A", quantity: 1 }] }).success);
  assert(!orderSchema.safeParse({ ...base, lines: [{ sku: "A", quantity: 1.2 }] }).success);
  assert(!orderSchema.safeParse({ ...base, lines: [{ sku: "A", quantity: 1 }, { sku: "A", quantity: 1 }] }).success);
  assert(!requestSchema.safeParse({ ...base, service: "xerox", visit: "", spec: { size: "a3", colour: false, duplex: true, pages: 0, copies: 1 } }).success);
  assert.deepEqual(nextOrderStatuses("preparing", "delivery"), ["out-for-delivery", "cancelled"]);
  assert.deepEqual(nextOrderStatuses("completed", "pickup"), []);
});
test("CSV round trip preserves stock and variants, rejects malformed and duplicate rows", () => {
  const [product, other] = demoData.products;
  const exported = exportInventory([product, other]);
  const [row] = importInventory(exported);
  assert.equal(row.id, product.id);
  assert.equal(row.name.te, product.name.te);
  assert.equal(row.variants.length, product.variants.length);
  assert.equal(row.variants[0].price, product.variants[0].price);
  assert.throws(() => importInventory(exported + "\r\n" + exported.split("\r\n")[1]));
  assert.throws(() => importInventory("sku,price\r\nthing,0"));
});
