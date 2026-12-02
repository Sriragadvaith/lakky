import { defineConfig, type Project } from "@playwright/test";
import base from "./playwright.config";

const engines = ["chromium", "firefox", "webkit"] as const;
const projects: Project[] = engines.flatMap(browserName => ["desktop", "mobile"].map(profile => ({
  name: `${browserName}-${profile}`,
  use: {
    browserName,
    viewport: profile === "mobile" ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: profile === "mobile",
    launchOptions: browserName === "chromium" ? base.use?.launchOptions : {}
  }
})));

export default defineConfig({
  ...base,
  projects
});
