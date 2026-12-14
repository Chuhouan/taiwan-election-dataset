import { defineConfig } from "@playwright/test";
const editionPort = process.env.ATLAS_PREVIEW_PORT || "4173";
const baseURL = "http://127.0.0.1:" + editionPort;
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: editionPort === "4175" ? "python scripts/serve.py --verify-original"
      : editionPort === "4174" ? "python scripts/serve.py --mainland" : "python scripts/serve.py",
    url: baseURL,
    reuseExistingServer: true,
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
});
