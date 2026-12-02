import { z } from "zod";

export const localized = z.object({ en: z.string().trim().min(1).max(300), te: z.string().trim().min(1).max(300) });
export const slug = z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const money = z.number().int().min(0).max(100_000_000);
const phone = z.string().trim().regex(/^(?:\+91[ -]?)?[6-9]\d{9}$/);
const optionalPhone = z.union([z.literal(""), phone]);
const imagePath = z.string().max(600).refine(path => !path || (/^\/(?![\/\\])/.test(path) && !path.includes("\\")) || /^https:\/\//.test(path));
export const variantSchema = z.object({
  sku: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/),
  barcode: z.string().trim().max(60).optional(),
  size: z.string().trim().min(1).max(80),
  price: money,
  mrp: money.optional(),
  stock: z.number().int().min(0).max(1_000_000),
  lowStock: z.number().int().min(0).max(1_000_000).default(5),
  active: z.boolean().default(true)
}).refine(v => v.mrp === undefined || v.mrp >= v.price);
export const productSchema = z.object({
  id: slug,
  department: slug,
  subcategory: z.string().trim().min(1).max(80),
  name: localized,
  brand: z.string().trim().min(1).max(100),
  description: localized.optional(),
  image: imagePath.optional(),
  images: z.array(imagePath).max(10).optional(),
  aliases: z.array(z.string().max(100)).max(15).default([]),
  variants: z.array(variantSchema).min(1).max(40),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  updatedAt: z.string().optional()
}).refine(p => new Set(p.variants.map(v => v.sku.toUpperCase())).size === p.variants.length);
export const settingsSchema = z.object({
  name: z.string().trim().min(1).max(80),
  teluguName: z.string().trim().min(1).max(100),
  location: z.string().trim().min(1).max(100),
  address: z.string().trim().max(240),
  hours: z.string().trim().max(120),
  phone: optionalPhone,
  whatsapp: optionalPhone,
  logo: imagePath,
  delivery: z.boolean(),
  deliveryArea: z.string().trim().max(160),
  deliveryFee: money,
  cod: z.boolean(),
  open: z.boolean(),
  headline: localized,
  subhead: localized,
  featuredDepartments: z.array(slug).max(9),
  defaultLanguage: z.enum(["en", "te"]),
  uploads: z.boolean()
});
export const serviceSchema = z.object({
  id: slug, name: localized, description: localized, requires: localized,
  group: z.enum(["printing", "online"]), active: z.boolean(), price: money
});
export const posterSizes = ["A3", "A2", "A1", "Custom"] as const;
export const posterPapers = ["Matte", "Gloss", "Uncoated"] as const;
export const ratesSchema = z.object({
  a4Mono: money, a4Colour: money, a3Mono: money, a3Colour: money, duplexBySheet: z.boolean(),
  posterSizes: z.array(z.enum(posterSizes)).min(1).max(4).optional(),
  posterPapers: z.array(z.enum(posterPapers)).min(1).max(3).optional(),
  posterMono: z.boolean().optional(),
  posterA3: money.optional(), posterA2: money.optional(), posterA1: money.optional()
});
export const cartLineSchema = z.object({ sku: z.string().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/), quantity: z.number().int().min(1).max(99) });
export const linesSchema = z.array(cartLineSchema).min(1).max(40)
  .refine(lines => new Set(lines.map(line => line.sku)).size === lines.length);
const contact = z.object({ name: z.string().trim().min(2).max(80), phone, notes: z.string().trim().max(500) });
export const orderSchema = contact.extend({
  key: z.uuid(), lines: linesSchema, method: z.enum(["pickup", "delivery"]),
  payment: z.enum(["at-shop", "cod"]), address: z.string().trim().max(240)
}).refine(order => order.method === "pickup" || order.address.length >= 8)
  .refine(order => (order.method === "pickup") === (order.payment === "at-shop"));
export const orderSubmissionSchema = z.object({
  request: orderSchema,
  quote: z.object({
    total: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    deliveryFee: money,
    lines: z.array(z.object({ sku: cartLineSchema.shape.sku, unitPrice: money })).min(1).max(40)
  })
}).refine(({ request, quote }) => quote.lines.length === request.lines.length &&
  new Set(quote.lines.map(line => line.sku)).size === quote.lines.length &&
  request.lines.every(line => quote.lines.some(quoted => quoted.sku === line.sku)));
export const printSpecSchema = z.object({
  size: z.enum(["a4", "a3"]), colour: z.boolean(), duplex: z.boolean(),
  pages: z.number().int().min(1).max(500), copies: z.number().int().min(1).max(100)
});
export const printingFilesMax = 3 * 1024 * 1024;
export const perPageServices = ["xerox", "document-printing", "colour-printing", "photo-printing"];
export const requestSchema = contact.extend({
  key: z.uuid(), service: slug, visit: z.string().max(40), spec: printSpecSchema.optional(),
  poster: z.object({ dimensions: z.enum(posterSizes), paper: z.enum(posterPapers),
    quantity: z.number().int().min(1).max(100), design: z.enum(["provided", "custom"]), colour: z.boolean().default(true) }).optional()
});
export type Lang = "en" | "te";
export type Product = z.infer<typeof productSchema>;
export type Variant = z.infer<typeof variantSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Rates = z.infer<typeof ratesSchema>;
export type Service = z.infer<typeof serviceSchema>;
export type OrderInput = z.infer<typeof orderSchema>;
export type PrintSpec = z.infer<typeof printSpecSchema>;
export type ServiceInput = z.infer<typeof requestSchema>;
export type CartLine = z.infer<typeof linesSchema>[number];
export type OrderStatus = "requested" | "confirmed" | "preparing" | "ready" | "out-for-delivery" | "completed" | "cancelled";
export type RequestStatus = "requested" | "reviewing" | "ready" | "completed" | "cancelled";
export type OrderLine = CartLine & { name: string; size: string; price: number };
export type Order = {
  reference: string; method: OrderInput["method"]; subtotal: number; fee: number; total: number;
  lines: OrderLine[]; status: OrderStatus; createdAt: string; name?: string; phone?: string; address?: string; notes?: string;
};
export type ServiceRequest = {
  reference: string; service: string; estimate: number | null; group: Service["group"]; status: RequestStatus;
  createdAt: string; finalCharge?: number; filePath?: string; name?: string; phone?: string; notes?: string;
  visit?: string; spec?: PrintSpec; poster?: ServiceInput["poster"];
};
export type StoreData = { settings: Settings; products: Product[]; services: Service[]; rates: Rates; demo: boolean };
