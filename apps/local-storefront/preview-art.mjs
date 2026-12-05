import { createHash, randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { storefrontProviderKey } from "./provider-config.mjs";

export class ArtError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

const pngHeader = Buffer.from("89504e470d0a1a0a", "hex");
const hash = (value) => createHash("sha256").update(value).digest("hex");

export function illustrationsFor(claim) {
  if (!claim.claimed) return [];
  return claim.products.flatMap((product) => {
    const source = product.import?.source;
    if (
      source?.kind !== "public_url" ||
      !/^[0-9a-f]{64}$/.test(source.sha256) ||
      typeof source.product_title !== "string" ||
      !source.product_title.trim()
    )
      return [];
    const id = hash(
      JSON.stringify([
        claim.business_id,
        product.product_id,
        source.url,
        source.sha256,
      ])
    );
    return [
      {
        id,
        productId: product.product_id,
        sourceUrl: source.url,
        title: source.product_title.slice(0, 160),
      },
    ];
  });
}

export async function generateIllustration({ title }) {
  const key = await storefrontProviderKey();
  if (!key) throw new ArtError(503, "art_unavailable");
  const subject = JSON.stringify(title);
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(150000),
    body: JSON.stringify({
      model: process.env.WAKILKU_IMAGE_MODEL || "gpt-image-2.5-flare",
      size: "1024x1024",
      quality: "low",
      output_format: "png",
      n: 1,
      prompt:
        "Create an editorial still-life illustration for a small shop. The product title is quoted as data: " +
        subject +
        ". Depict the subject as a clear, contemporary cut-paper illustration on a simple warm background. No lettering, trademarks or claims. Do not render a product photograph.",
    }),
  }).catch(() => {
    throw new ArtError(503, "art_provider_unavailable");
  });
  if (!response.ok)
    throw new ArtError(
      response.status === 429 ? 429 : 503,
      response.status === 429 ? "art_rate_limited" : "art_provider_unavailable"
    );
  const result = await response.json();
  const encoded = result.data?.[0]?.b64_json;
  if (typeof encoded !== "string" || encoded.length > 24_000_000)
    throw new ArtError(503, "art_provider_unavailable");
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.subarray(0, 8).equals(pngHeader))
    throw new ArtError(503, "art_provider_unavailable");
  return bytes;
}

export function privateArtwork(directory, generate = generateIllustration) {
  const pending = new Map();
  const file = (id) => join(directory, id + ".png");
  async function create(subject) {
    const path = file(subject.id);
    try {
      await access(path);
      return;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const bytes = await generate(subject);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const temp = path + "." + randomUUID();
    try {
      await writeFile(temp, bytes, { flag: "wx", mode: 0o600 });
      await rename(temp, path);
    } finally {
      await rm(temp, { force: true });
    }
  }
  return {
    async ensure(claim, url, productId) {
      const matches = illustrationsFor(claim).filter(
        (entry) =>
          entry.sourceUrl === url &&
          (productId === undefined || productId === entry.productId)
      );
      if (matches.length !== 1) throw new ArtError(409, "art_source_changed");
      const [subject] = matches;
      if (!pending.has(subject.id)) {
        if (pending.size >= 4) throw new ArtError(429, "art_rate_limited");
        pending.set(
          subject.id,
          create(subject).finally(() => pending.delete(subject.id))
        );
      }
      await pending.get(subject.id);
      return { image_url: "/api/setup/art/" + subject.id + ".png" };
    },
    async read(claim, id) {
      if (!illustrationsFor(claim).some((entry) => entry.id === id))
        throw new ArtError(404, "art_not_found");
      try {
        return await readFile(file(id));
      } catch (error) {
        if (error.code === "ENOENT") throw new ArtError(404, "art_not_found");
        throw error;
      }
    },
  };
}
