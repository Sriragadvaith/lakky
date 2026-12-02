"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { availableProducts, findCartEntry, nextOrderStatuses, nextRequestStatuses, quoteOrder, quoteService, restoreCart } from "@/lib/business";
import { translate, type Label } from "@/lib/i18n";
import type { CartLine, Lang, Order, OrderInput, OrderStatus, Product, Rates, RequestStatus, Service, ServiceInput, ServiceRequest, Settings, StoreData } from "@/lib/model";

type DemoChanges = {
  products?: Product[]; settings?: Settings; rates?: Rates; services?: Service[];
  orders: (Order & { key: string })[]; requests: (ServiceRequest & { key: string })[];
};
const initialDemo: DemoChanges = { orders: [], requests: [] };
const initialCart: CartLine[] = [];
const storageEvent = "smart-general-store-update";
const subscribe = (callback: () => void) => {
  window.addEventListener("storage", callback);
  window.addEventListener(storageEvent, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(storageEvent, callback); };
};
const cache = new Map<string, { raw: string; parsed: unknown }>();
const subscribeToHydration = () => () => {};

export function useHydrated() {
  return useSyncExternalStore(subscribeToHydration, () => true, () => false);
}
const temporaryStore = new Map<string, unknown>();
function readLocal<T>(key: string, initial: T, sanitize?: (value: unknown) => T): T {
  if (temporaryStore.has(key)) return temporaryStore.get(key) as T;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return initial;
    const saved = cache.get(key);
    if (saved?.raw === raw) return saved.parsed as T;
    const value: unknown = JSON.parse(raw);
    const parsed = sanitize ? sanitize(value) : value as T;
    cache.set(key, { raw, parsed });
    return parsed;
  } catch { return initial; }
}
function writeLocal<T>(key: string, value: T, ephemeral = false) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    temporaryStore.delete(key);
  } catch {
    if (!ephemeral) return false;
    temporaryStore.set(key, value);
  }
  window.dispatchEvent(new Event(storageEvent));
  return true;
}
const languageKey = "smart-store-language";
const readCart = (key: string) => readLocal(key, initialCart, restoreCart);
const readLanguage = (initial: Lang) => {
  const value = readLocal<Lang>(languageKey, initial);
  return value === "en" || value === "te" ? value : initial;
};
const demoKey = "smart-store-demo-v1";
type Context = StoreData & {
  lang: Lang; setLang: (lang: Lang) => void; t: (label: Label) => string;
  cart: CartLine[]; add: (sku: string, quantity: number) => Label; updateCart: (sku: string, quantity: number) => void;
  removeOrderedQuantities: (lines: CartLine[]) => void; changes: DemoChanges; editDemo: (changes: Partial<DemoChanges>) => boolean;
  demoOrder: (input: OrderInput) => Order | null; demoRequest: (input: ServiceInput) => ServiceRequest | null;
  demoOrderStatus: (reference: string, status: OrderStatus) => boolean;
  demoRequestStatus: (reference: string, status: RequestStatus, charge?: number) => boolean;
};
const StoreContext = createContext<Context | null>(null);
export function StoreProvider({ base, initialLang, children }: { base: StoreData; initialLang: Lang; children: ReactNode }) {
  const change = useSyncExternalStore(subscribe, () => base.demo ? readLocal<DemoChanges>(demoKey, initialDemo) : initialDemo, () => initialDemo);
  const cartKey = base.demo ? "smart-store-demo-cart" : "smart-store-live-cart";
  const cart = useSyncExternalStore(subscribe, () => readCart(cartKey), () => initialCart);
  const lang = useSyncExternalStore(subscribe, () => readLanguage(change.settings?.defaultLanguage ?? initialLang), () => initialLang);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const state = useMemo<Context>(() => {
    const { products = base.products, services = base.services, settings = base.settings, rates = base.rates } = change;
    const editDemo = (patch: Partial<DemoChanges>) => base.demo && writeLocal(demoKey, { ...readLocal(demoKey, initialDemo), ...patch });
    const updateCart = (sku: string, quantity: number) => {
      const current = readCart(cartKey);
      const entry = findCartEntry(sku, products);
      if (quantity && (!entry || !Number.isInteger(quantity) || quantity < 0 || quantity > Math.min(99, entry.variant.stock))) return;
      const index = current.findIndex(line => line.sku === sku);
      if (quantity && index < 0 && current.length >= 40) return;
      const next = index < 0 ? (quantity ? [...current, { sku, quantity }] : current)
        : quantity ? current.map(line => line.sku === sku ? { sku, quantity } : line)
          : current.filter(line => line.sku !== sku);
      writeLocal(cartKey, next, true);
    };
    return {
      ...base, products, settings, services, rates, cart, lang, changes: change,
      t: label => translate(lang, label),
      setLang: value => {
        document.cookie = `store-language=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
        writeLocal(languageKey, value, true);
      },
      editDemo, updateCart,
      removeOrderedQuantities: lines => {
        const ordered = new Map(lines.map(line => [line.sku, line.quantity]));
        const remaining = readCart(cartKey).flatMap(line => {
          const quantity = line.quantity - (ordered.get(line.sku) ?? 0);
          return quantity > 0 ? [{ sku: line.sku, quantity }] : [];
        });
        writeLocal(cartKey, remaining, true);
      },
      add: (sku, count) => {
        if (!Number.isInteger(count) || count < 1) return "limit";
        const current = readCart(cartKey);
        const quantity = count + (current.find(line => line.sku === sku)?.quantity ?? 0);
        const entry = findCartEntry(sku, products);
        if (!entry || quantity > Math.min(99, entry.variant.stock)) return "limit";
        if (current.length >= 40 && !current.some(line => line.sku === sku)) return "maxCart";
        updateCart(sku, quantity);
        return "added";
      },
      demoOrder: input => {
        if (!base.demo) return null;
        const latest = readLocal<DemoChanges>(demoKey, initialDemo);
        const duplicate = latest.orders.find(order => order.key === input.key);
        if (duplicate) return duplicate;
        const catalogue = latest.products ?? products;
        const quote = quoteOrder(input, catalogue, latest.settings ?? settings);
        if (!quote) return null;
        const order = { ...quote, key: input.key, reference: `DEMO-${input.key.slice(0, 8).toUpperCase()}`,
          method: input.method, status: "requested" as const, createdAt: new Date().toISOString() };
        const next = catalogue.map(product => ({ ...product, variants: product.variants.map(variant => {
          const line = input.lines.find(line => line.sku === variant.sku);
          return line ? { ...variant, stock: variant.stock - line.quantity } : variant;
        }) }));
        return editDemo({ products: next, orders: [order, ...latest.orders] }) ? order : null;
      },
      demoRequest: input => {
        if (!base.demo || !settings.open) return null;
        const latest = readLocal<DemoChanges>(demoKey, initialDemo);
        const duplicate = latest.requests.find(request => request.key === input.key);
        if (duplicate) return duplicate;
        const service = services.find(candidate => candidate.id === input.service && candidate.active);
        if (!service) return null;
        const estimate = quoteService(service, rates, input);
        const request = {
          key: input.key, reference: `DEMO-${input.key.slice(0, 8).toUpperCase()}`, service: input.service, group: service.group,
          status: "requested" as const, estimate, spec: input.spec, poster: input.poster,
          visit: input.visit || undefined, createdAt: new Date().toISOString()
        };
        return editDemo({ requests: [request, ...latest.requests] }) ? request : null;
      },
      demoOrderStatus: (reference, status) => {
        const latest = readLocal<DemoChanges>(demoKey, initialDemo);
        const order = latest.orders.find(candidate => candidate.reference === reference);
        if (!order || !nextOrderStatuses(order.status, order.method).includes(status)) return false;
        return editDemo({
          orders: latest.orders.map(candidate => candidate.reference === reference ? { ...candidate, status } : candidate),
          ...(status === "cancelled" ? { products: (latest.products ?? products).map(product => ({ ...product, variants: product.variants.map(variant => {
            const line = order.lines.find(line => line.sku === variant.sku);
            return line ? { ...variant, stock: variant.stock + line.quantity } : variant;
          }) })) } : {})
        });
      },
      demoRequestStatus: (reference, status, finalCharge) => {
        const latest = readLocal<DemoChanges>(demoKey, initialDemo);
        const request = latest.requests.find(candidate => candidate.reference === reference);
        if (!request || (request.status !== status && !nextRequestStatuses(request.status).includes(status))) return false;
        return editDemo({ requests: latest.requests.map(candidate => candidate.reference === reference ? { ...candidate, status, finalCharge } : candidate) });
      }
    };
  }, [base, cart, cartKey, change, lang]);
  return <StoreContext.Provider value={state}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("Store provider is missing");
  return context;
}

export function useCatalogue() {
  const { products } = useStore();
  return useMemo(() => availableProducts(products), [products]);
}
