import { cartLineSchema, linesSchema, posterPapers, posterSizes, type CartLine, type Lang, type Order, type OrderInput, type OrderStatus, type PrintSpec,
  type Product, type Rates, type RequestStatus, type Service, type ServiceInput, type Settings, type Variant } from "./model";

function currency(locale: string, decimals: number) {
  return new Intl.NumberFormat(locale, {
    style: "currency", currency: "INR", minimumFractionDigits: decimals, maximumFractionDigits: decimals
  });
}
const currencyFormats = { en: [currency("en-IN", 0), currency("en-IN", 2)], te: [currency("te-IN", 0), currency("te-IN", 2)] };
export function rupees(paise: number, lang: Lang = "en") {
  return currencyFormats[lang][paise % 100 ? 1 : 0].format(paise / 100);
}

const normalize = (value: string) => value.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
export function matches(query: string, ...fields: string[]) {
  const haystack = normalize(fields.join(" "));
  return normalize(query).split(" ").every(word => haystack.includes(word));
}

export function availableProducts(products: Product[]) {
  return products.filter(product => product.active && product.variants.some(variant => variant.active));
}

type CartEntry = { product: Product; variant: Variant };
const variantIndexes = new WeakMap<Product[], Map<string, CartEntry>>();
export function findCartEntry(sku: string, products: Product[]) {
  let index = variantIndexes.get(products);
  if (!index) {
    index = new Map(availableProducts(products).flatMap(product =>
      product.variants.filter(variant => variant.active).map(variant => [variant.sku, { product, variant }] as const)));
    variantIndexes.set(products, index);
  }
  return index.get(sku);
}

export function cartDetails(lines: CartLine[], products: Product[]) {
  return lines.map(line => ({ ...line, entry: findCartEntry(line.sku, products) }));
}

export function restoreCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const seen = new Map<string, CartLine>();
  for (const row of value) {
    const result = cartLineSchema.safeParse(row);
    if (result.success && !seen.has(result.data.sku)) seen.set(result.data.sku, result.data);
    if (seen.size === 40) break;
  }
  return [...seen.values()];
}

export function quoteOrder(input: Pick<OrderInput, "lines" | "method">, products: Product[], settings: Settings) {
  if (!settings.open || (input.method === "delivery" && (!settings.delivery || !settings.cod))) return null;
  const parsed = linesSchema.safeParse(input.lines);
  if (!parsed.success) return null;
  const details = cartDetails(parsed.data, products);
  if (details.some(line => !line.entry || line.quantity > line.entry.variant.stock)) return null;
  const lines = details.flatMap(({ sku, quantity, entry }) => entry ? [{
    sku, quantity, name: entry.product.name.en, size: entry.variant.size, price: entry.variant.price
  }] : []);
  const subtotal = lines.reduce((total, line) => total + line.quantity * line.price, 0);
  const fee = input.method === "delivery" ? settings.deliveryFee : 0;
  return { lines, subtotal, fee, total: subtotal + fee };
}

export function estimatePrint(spec: PrintSpec, rates: Rates, servicePrice = 0) {
  const rate = spec.size === "a3" ? (spec.colour ? rates.a3Colour : rates.a3Mono)
    : (spec.colour ? rates.a4Colour : rates.a4Mono);
  const units = spec.duplex && rates.duplexBySheet ? Math.ceil(spec.pages / 2) : spec.pages;
  return rate * units * spec.copies + servicePrice;
}

export function posterOptions(rates: Rates) {
  return { sizes: rates.posterSizes ?? posterSizes, papers: rates.posterPapers ?? posterPapers, mono: rates.posterMono ?? false };
}

export function quoteService(service: Service, rates: Rates, { spec, poster }: Pick<ServiceInput, "spec" | "poster">) {
  if (!poster) return spec ? estimatePrint(spec, rates, service.price) : service.price;
  if (poster.design === "custom" || poster.dimensions === "Custom") return null;
  const prices = { A3: rates.posterA3, A2: rates.posterA2, A1: rates.posterA1 };
  return (prices[poster.dimensions] ?? service.price) * poster.quantity;
}

export function whatsappLink(number: string, message?: string) {
  const digits = number.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return `https://wa.me/91${local}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export function orderMessage(order: Order, customer: Pick<OrderInput, "name" | "address" | "notes">, store: string) {
  return [
    `${store} order request ${order.reference}`, `Customer: ${customer.name}`, "",
    ...order.lines.map(line => `${line.quantity} × ${line.name} (${line.size}) @ ${rupees(line.price)} each`), "",
    `Subtotal: ${rupees(order.subtotal)}`, `Delivery: ${rupees(order.fee)}`, `Total: ${rupees(order.total)}`,
    order.method === "delivery" ? `Delivery address: ${customer.address}` : "Shop pickup",
    ...(customer.notes ? [`Instructions: ${customer.notes}`] : []),
    "Please confirm availability and pickup or delivery details."
  ].join("\n");
}

export function nextOrderStatuses(status: OrderStatus, method: OrderInput["method"]): OrderStatus[] {
  switch (status) {
    case "requested": return ["confirmed", "cancelled"];
    case "confirmed": return ["preparing", "cancelled"];
    case "preparing": return [method === "pickup" ? "ready" : "out-for-delivery", "cancelled"];
    case "ready":
    case "out-for-delivery": return ["completed", "cancelled"];
    default: return [];
  }
}

export function nextRequestStatuses(status: RequestStatus): RequestStatus[] {
  switch (status) {
    case "requested": return ["reviewing", "cancelled"];
    case "reviewing": return ["ready", "cancelled"];
    case "ready": return ["completed", "cancelled"];
    default: return [];
  }
}
