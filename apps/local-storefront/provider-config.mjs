import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";

export async function storefrontProviderKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  // Worktrees can point to the operator's existing project environment file.
  const paths = process.env.WAKILKU_PROVIDER_ENV
    ? [process.env.WAKILKU_PROVIDER_ENV]
    : [
        new URL("./.local/image.env", import.meta.url),
        new URL("../../.env", import.meta.url),
      ];
  for (const path of paths) {
    try {
      const key = parseEnv(await readFile(path, "utf8")).OPENAI_API_KEY;
      if (key) return key;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}
