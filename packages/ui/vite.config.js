import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const catalogue =
  process.env.WAKILKU_CATALOGUE_DIR || path("../../assets/catalogue-library");
const publicAssets = ["catalogue.json", "photos/credits.json", "photos/*.jpg"]
  .filter((file) =>
    existsSync(catalogue + "/" + (file.includes("*") ? "photos" : file)),
  )
  .map((file) => ({
    src: catalogue + "/" + file,
    dest: file.startsWith("photos/")
      ? "assets/catalogue-library/photos"
      : "assets/catalogue-library",
  }));

export default defineConfig({
  build: { assetsInlineLimit: 0 },
  plugins: [
    tailwindcss(),
    ...(publicAssets.length ? [viteStaticCopy({ targets: publicAssets })] : []),
  ],
  resolve: { alias: { "@": path("./src") } },
  server: {
    fs: {
      allow: [
        path("."),
        path("../../assets/brand"),
        path("../../agamennon-codex/contracts/fixtures"),
      ],
    },
  },
});
