import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const port = process.env.INVENTORY_TEST_PORT || "3018";
const baseURL = `http://127.0.0.1:${port}`;
const database = process.env.INVENTORY_TEST_DB_PATH ??= join(tmpdir(), `lakky-test-${randomUUID()}`, "inventory.sqlite");
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/inventory.spec.ts",
  reporter: "list",
  timeout: 40_000,
  workers: 1,
  use: {
    baseURL, trace: "retain-on-failure",
    launchOptions: { args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] }
  },
  webServer: {
    command: `npm run ${process.env.INVENTORY_TEST_BUILD === "production" ? "start" : "dev"} -- --port ${port}`,
    url: baseURL,
    env: { INVENTORY_DB_PATH: database, INVENTORY_TEST_BUILD_DIR: process.env.INVENTORY_TEST_BUILD === "production" ? "" : ".next-inventory-test" },
    reuseExistingServer: false,
    timeout: 120_000
  }
});
