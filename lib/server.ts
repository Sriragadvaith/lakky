import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { demoData } from "./demo";
import { printingFilesMax, productSchema, ratesSchema, serviceSchema, settingsSchema, type StoreData } from "./model";

export const isLive = () => process.env.STORE_MODE === "live";
function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Live store is missing Supabase configuration");
  return { url, key };
}
export function privateDatabase() {
  const { url } = config();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Live store is missing its service-role key");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function privatePrintBucket(db: ReturnType<typeof privateDatabase>) {
  const name = "print-documents";
  const [{ data, error }, policy] = await Promise.all([db.storage.getBucket(name), db.rpc("print_storage_is_restricted")]);
  const types = data?.allowed_mime_types;
  const permitted = ["application/pdf", "image/jpeg", "image/png"];
  if (error || policy.error || policy.data !== true || !data || data.public !== false ||
      !data.file_size_limit || data.file_size_limit > printingFilesMax ||
      types?.length !== permitted.length || !permitted.every(type => types.includes(type))) return null;
  return db.storage.from(name);
}

export const printingUploadsAvailable = cache(async () => {
  try {
    if (!isLive() || !(await getSettings()).uploads) return false;
    return Boolean(await privatePrintBucket(privateDatabase()));
  } catch { return false; }
});
export async function staffDatabase() {
  const { url, key } = config();
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: { httpOnly: true, secure: process.env.SITE_URL?.startsWith("https://") ?? false, sameSite: "lax" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: values => {
        try { values.forEach(({ name, value, options }) => jar.set(name, value, options)); }
        catch { /* Cookies can only be written from a route handler or action. */ }
      }
    }
  });
}
export async function authenticatedStaff() {
  const db = await staffDatabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("admin_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  return data ? { user, db } : null;
}

function publicDatabase() {
  const { url, key } = config();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const getSettings = cache(async () => {
  if (!isLive()) return demoData.settings;
  const result = await publicDatabase().from("shop_settings").select("data").eq("id", "main").single();
  if (result.error) throw new Error("Store configuration unavailable");
  return settingsSchema.parse(result.data.data);
});

export const getServiceConfig = cache(async () => {
  if (!isLive()) return { settings: demoData.settings, rates: demoData.rates, services: demoData.services };
  const db = publicDatabase();
  const [settings, rates, services] = await Promise.all([
    getSettings(), db.from("service_pricing").select("data").eq("id", "printing").single(),
    db.from("service_definitions").select("data").order("id")
  ]);
  if (rates.error || services.error) throw new Error("Service configuration unavailable");
  return { settings, rates: ratesSchema.parse(rates.data.data), services: services.data.map(row => serviceSchema.parse(row.data)) };
});

async function getProducts() {
  const db = publicDatabase();
  const productRows: unknown[] = [];
  for (let offset = 0; ; offset += 300) {
    const result = await db.from("public_products").select("data").order("id").range(offset, offset + 299);
    if (result.error) throw new Error("Store catalogue unavailable");
    productRows.push(...result.data.map(row => row.data));
    if (result.data.length < 300) break;
  }
  return productRows.map(row => productSchema.parse(row));
}

export const getStore = cache(async (): Promise<StoreData> => {
  if (!isLive()) return demoData;
  const [configuration, products] = await Promise.all([getServiceConfig(), getProducts()]);
  return { demo: false, ...configuration, products };
});

export function siteUrl() {
  try { return new URL(process.env.SITE_URL ?? "http://localhost:3000"); }
  catch { return new URL("http://localhost:3000"); }
}

export const searchIndexEnabled = () => isLive() && process.env.ENABLE_INDEXING === "true" && Boolean(process.env.SITE_URL);
