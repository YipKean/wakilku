import { fileURLToPath } from "node:url";
const pkg = (name) =>
  fileURLToPath(
    new URL("../../packages/ui/node_modules/" + name, import.meta.url)
  );
export default {
  resolve: { alias: { "react-dom": pkg("react-dom"), react: pkg("react") } },
  build: { assetsInlineLimit: 0 },
};
