// Create an independent demo database from an existing portable catalogue.
import { DatabaseSync, backup } from "node:sqlite";
import { mkdtemp, link, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { demoCookies, demoShopId } from "../demo-cookies.mjs";
import { readPublishedCatalogue } from "../sqlite-catalogue.mjs";
if (process.argv.length !== 4) throw new Error("Supply a source catalogue and a new destination");
const source = resolve(process.argv[2]), destination = resolve(process.argv[3]);
const dir = await mkdtemp(join(dirname(destination), ".cookie-demo-"));
const staged = join(dir, "catalogue.sqlite");
try {
  const original = new DatabaseSync(source, { readOnly: true });
  try { await backup(original, staged); } finally { original.close(); }
  const db = new DatabaseSync(staged);
  try {
    db.exec("PRAGMA foreign_keys=ON; BEGIN");
    const row = db.prepare("SELECT product FROM published_products WHERE shop_id=? AND id=?").get(demoShopId, "00000000-0000-4000-8000-000000000002");
    const base = JSON.parse(row.product);
    const insert = db.prepare("INSERT INTO published_products(id,shop_id,product) VALUES(?,?,?)");
    for (const p of demoCookies(base)) insert.run(p.id, p.business_id, JSON.stringify(p));
    db.exec("COMMIT");
  } finally { db.close(); }
  const { products } = readPublishedCatalogue(staged, demoShopId);
  if (!products || products.filter(p => p.tags?.includes("matcha")).length < 6) throw new Error("Incomplete demo catalogue");
  await link(staged, destination);
} finally { await rm(dir, { recursive: true, force: true }); }
