import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

if (existsSync(".env.staging.local")) process.loadEnvFile(".env.staging.local");
const required = [
  "STAGING_APP_URL", "STAGING_PROJECT_REF", "STAGING_SUPABASE_URL", "STAGING_PUBLISHABLE_KEY",
  "STAGING_ADMIN_EMAIL", "STAGING_ADMIN_PASSWORD", "STAGING_CUSTOMER_EMAIL", "STAGING_CUSTOMER_PASSWORD",
  "STAGING_PRODUCT_ID", "STAGING_SKU", "STAGING_QA_PHONE", "STAGING_WHATSAPP_NUMBER"
];
const missing = required.filter(name => !process.env[name]?.trim());
if (missing.length) throw new Error(`Authorized staging configuration is missing: ${missing.join(", ")}`);
const project = process.env.STAGING_PROJECT_REF;
const supabase = new URL(process.env.STAGING_SUPABASE_URL!);
const app = new URL(process.env.STAGING_APP_URL!);
if (supabase.origin !== `https://${project}.supabase.co` || app.username || app.password ||
    (app.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(app.hostname))) {
  throw new Error("Use the explicit authorized staging project and its app origin.");
}
if (process.env.SUPABASE_URL && process.env.SUPABASE_URL !== supabase.origin) {
  throw new Error("The application Supabase URL conflicts with the explicit staging project.");
}
if (process.env.STAGING_CUSTOMER_EMAIL === process.env.STAGING_ADMIN_EMAIL) {
  throw new Error("Provide distinct shopper and staff staging accounts.");
}

export default defineConfig({
  testDir: "tests/staging", workers: 1, timeout: 120_000, reporter: "list",
  use: { baseURL: app.origin, trace: "off", screenshot: "off", video: "off", acceptDownloads: true }
});
