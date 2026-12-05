import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const preview = readFileSync(new URL("./demo-preview.html", import.meta.url), "utf8");

export async function serveDemo(req, res, createPlugin, cards) {
  const url = new URL(req.url, "http://localhost");
  const headers = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
  if (req.method !== "GET") return res.writeHead(405, { ...headers, allow: "GET" }).end();
  if (url.pathname === "/demo" || url.pathname === "/demo/" || url.pathname === "/demo/cards") {
    const card = url.pathname === "/demo/cards";
    const policy = card
      ? "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'"
      : "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; frame-ancestors 'none'";
    return res.writeHead(200, { ...headers, "content-type": "text/html; charset=utf-8", "content-security-policy": policy }).end(card ? cards : preview);
  }
  const search = url.pathname === "/demo/products";
  const recalculate = url.pathname === "/demo/recalculate";
  if (!search && !recalculate && url.pathname !== "/demo/budget") return res.writeHead(404, headers).end();
  let args;
  try {
    args = search ? {} : JSON.parse(url.searchParams.get("args") ?? "");
  } catch {
    return res.writeHead(400, headers).end("Invalid budget request");
  }

  // Exercise the registered tools, their schema validation and their current data source.
  const plugin = createPlugin();
  const client = new Client({ name: "wakilku-demo-preview", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await plugin.connect(serverTransport);
    await client.connect(clientTransport);
    const tool = search ? "search_products" : recalculate ? "recalculate_product_budget" : "check_product_budget";
    const result = await client.callTool({ name: tool, arguments: args });
    res.writeHead(200, { ...headers, "content-type": "application/json" }).end(JSON.stringify(result));
  } catch {
    res.writeHead(502, headers).end("WakilKu could not complete this request.");
  } finally {
    await Promise.allSettled([client.close(), plugin.close()]);
  }
}
