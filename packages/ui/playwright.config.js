import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://127.0.0.1:4287",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    reducedMotion: "reduce",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4287 --strictPort",
    url: "http://127.0.0.1:4287",
  },
  projects: [
    {
      name: "narrow",
      use: { viewport: { width: 360, height: 800 }, hasTouch: true },
    },
    { name: "wide", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
