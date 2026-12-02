import { z } from "zod";
import { departmentFor } from "./departments";
import { money, productSchema, ratesSchema, serviceSchema, settingsSchema, type Order, type Product, type Service, type ServiceRequest } from "./model";

export const adminSections = ["dashboard", "products", "inventory", "orders", "printing", "services", "settings"] as const;
export type AdminSection = typeof adminSections[number];
export type AdminData = { products: Product[]; orders: Order[]; requests: ServiceRequest[]; services: Service[] };
const product = productSchema.refine(item => Boolean(departmentFor(item.department)));
const settings = settingsSchema.refine(item => item.featuredDepartments.every(id => Boolean(departmentFor(id))));
export const adminActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("products"), items: z.array(product).min(1).max(150) }),
  z.object({ action: z.literal("settings"), item: settings }),
  z.object({ action: z.literal("rates"), item: ratesSchema }),
  z.object({ action: z.literal("service"), item: serviceSchema }),
  z.object({ action: z.literal("order"), ref: z.string().max(50), status: z.enum(["requested", "confirmed", "preparing", "ready", "out-for-delivery", "completed", "cancelled"]) }),
  z.object({ action: z.literal("request"), ref: z.string().max(50), status: z.enum(["requested", "reviewing", "ready", "completed", "cancelled"]), charge: money.optional() })
]);

export function validateBatch(items: Product[], catalogue: Product[]) {
  const ids = new Set<string>();
  const owners = new Map(catalogue.flatMap(item => item.variants.map(variant => [variant.sku.toUpperCase(), item.id] as const)));
  for (const item of items) {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
    for (const variant of item.variants) {
      const sku = variant.sku.toUpperCase();
      if (owners.has(sku) && owners.get(sku) !== item.id) return false;
      owners.set(sku, item.id);
    }
  }
  return true;
}

const csvColumns = ["id","department","subcategory","english","telugu","brand","sku","barcode","size","price_paise","mrp_paise","stock","low_stock","product_active","pack_active","featured","image"];
const encodeCell = (value: unknown) => {
  let cell = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(cell)) cell = "'" + cell;
  return '"' + cell.replace(/"/g, '""') + '"';
};
export function exportInventory(products: Product[]) {
  return [csvColumns.join(","), ...products.flatMap(p => p.variants.map(v => [
    p.id, p.department, p.subcategory, p.name.en, p.name.te, p.brand, v.sku, v.barcode, v.size, v.price, v.mrp,
    v.stock, v.lowStock, p.active, v.active, p.featured, p.image
  ].map(encodeCell).join(",")))].join("\r\n");
}

function readCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index++; }
      else if (quoted || !cell) quoted = !quoted;
      else throw new Error("Invalid quoted CSV field.");
    } else if (!quoted && (char === "\n" || char === "\r" || char === ",")) {
      row.push(cell); cell = "";
      if (char !== ",") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (char === "\r" && text[index + 1] === "\n") index++;
      }
    } else cell += char;
  }
  if (quoted) throw new Error("Unclosed quoted CSV field.");
  if (row.length || cell) rows.push([...row, cell]);
  return rows;
}

export function importInventory(text: string) {
  const [headers, ...rows] = readCsv(text.replace(/^\uFEFF/, ""));
  if (headers?.join(",") !== csvColumns.join(",") || !rows.length) throw new Error("Use the exported CSV column layout.");
  const products = new Map<string, Product>();
  for (const [index, row] of rows.entries()) {
    if (row.length !== csvColumns.length) throw new Error(`Incorrect number of columns on row ${index + 2}.`);
    const [id, department, subcategory, en, te, brand, sku, barcode, size, price, mrp, stock, lowStock, active, packActive, featured, image] = row;
    if (![price, stock, lowStock, ...(mrp === "" ? [] : [mrp])].every(v => /^\d+$/.test(v)) ||
      ![active, packActive, featured].every(v => v === "true" || v === "false")) throw new Error(`Invalid values on row ${index + 2}.`);
    const existing = products.get(id);
    const item = { id, department, subcategory, name: { en, te }, brand, image, aliases: [], active: active === "true", featured: featured === "true" };
    if (existing && (existing.department !== department || existing.subcategory !== subcategory || existing.name.en !== en ||
      existing.name.te !== te || existing.brand !== brand || existing.image !== image || existing.active !== item.active || existing.featured !== item.featured)) {
      throw new Error(`Conflicting product details on row ${index + 2}.`);
    }
    products.set(id, { ...item, variants: [...(existing?.variants ?? []), { sku: sku.toUpperCase(), barcode, size,
      price: Number(price), mrp: mrp ? Number(mrp) : undefined, stock: Number(stock), lowStock: Number(lowStock), active: packActive === "true" }] });
  }
  const parsed = product.array().min(1).max(150).safeParse([...products.values()]);
  if (!parsed.success || !validateBatch(parsed.data, [])) throw new Error("Check product fields, sizes and unique SKUs. Import up to 150 products at a time.");
  return parsed.data;
}
