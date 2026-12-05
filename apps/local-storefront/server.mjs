import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, chmod } from "node:fs/promises";
import { localPool, migrate } from "../../packages/business/dist/database.js";
import { fixture, seed } from "../../packages/business/dist/seed.js";
import {
  loadLavaaObservation,
  provisionObservationSession,
} from "../../packages/business/source-observations.mjs";
import { cleanRehearsalProfile } from "../../packages/business/rehearsal-profile.mjs";
import {
  provisionSession,
  resolveSession,
  SessionError,
} from "../../packages/business/local-session.mjs";
import { createSellerServer } from "../../packages/business/seller-server.mjs";

const origin = "http://127.0.0.1:4317";
if (new URL(process.env.DATABASE_URL).pathname !== "/wakilku_storefront")
  throw Error("Dedicated fixture database required");
const pool = localPool();
await migrate(pool);
await seed(pool);
await cleanRehearsalProfile(pool);
await loadLavaaObservation(pool);
const observationBearer = await provisionObservationSession(pool, "lavaa");
const bearer = await provisionSession(pool, "seller");
const ownerCode = randomBytes(24).toString("hex");
const ownerSession = randomBytes(32).toString("hex");
const deadline = Date.now() + 3600000;
const upstream = createSellerServer({ pool, allowedOrigin: origin });
await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
const product = "/v1/products/" + fixture.productId;
const seller = "/v1/seller/products/" + fixture.productId;
const routes = new Map([
  [
    "GET /api/shop",
    "/v1/public/businesses/" + fixture.businessId + "/catalogue",
  ],
  ["GET /api/owner", seller],
  ["GET /api/source", "/v1/source-observations/lavaa"],
  ["POST /api/import", seller + "/import"],
  ["PUT /api/draft", seller + "/draft"],
  ...["review", "publish", "unpublish"].map((action) => [
    "POST /api/" + action,
    product + "/" + action,
  ]),
]);
const mime = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
};
const server = createServer(async (req, res) => {
  function fail(code, message) {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: message } }));
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );
  try {
    if ("http://" + req.headers.host !== origin)
      return fail(403, "invalid_host");
    const write = req.method !== "GET";
    if (
      write &&
      (req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json")
    )
      return fail(403, "origin_or_content_type");
    const target = routes.get(req.method + " " + req.url);
    const login = req.url === "/api/login" && req.method === "POST";
    if (target || login) {
      const authenticated =
        req.headers.cookie?.split("; ").includes("wk_owner=" + ownerSession) &&
        Date.now() < deadline;
      if (!login && req.url !== "/api/shop" && !authenticated)
        return fail(401, "owner_session_required");
      const chunks = [];
      let bytes = 0;
      if (write) {
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 16384) return fail(413, "body_too_large");
          chunks.push(chunk);
        }
      }
      const body = write ? Buffer.concat(chunks) : undefined;
      if (login) {
        if (Date.now() >= deadline || JSON.parse(body).code !== ownerCode)
          return fail(403, "invalid_operator_code");
        res.setHeader(
          "Set-Cookie",
          "wk_owner=" +
            ownerSession +
            "; HttpOnly; SameSite=Strict; Path=/api; Max-Age=3600"
        );
        res.end("{}");
        return;
      }
      const headers = {};
      if (req.url === "/api/source") {
        // The observation grant belongs to this operator. Check the seller session before using it.
        await resolveSession(pool, "Bearer " + bearer);
        headers.Authorization = "Bearer " + observationBearer;
      } else if (req.url !== "/api/shop")
        headers.Authorization = "Bearer " + bearer;
      if (write) headers["Content-Type"] = "application/json";
      if (req.headers["idempotency-key"])
        headers["Idempotency-Key"] = req.headers["idempotency-key"];
      const response = await fetch(
        "http://127.0.0.1:" + upstream.address().port + target,
        {
          method: req.method,
          headers,
          body,
        }
      );
      res.writeHead(response.status, { "Content-Type": "application/json" });
      res.end(await response.text());
      return;
    }
    const file = ["/", "/owner"].includes(req.url) ? "/index.html" : req.url;
    if (
      write ||
      (file !== "/index.html" &&
        !/^\/assets\/[\w.-]+\.(js|css|png|svg|jpg)$/.test(file))
    )
      return fail(404, "not_found");
    const data = await readFile(new URL("./dist" + file, import.meta.url));
    res.writeHead(200, { "Content-Type": mime[file.split(".").pop()] });
    res.end(data);
  } catch (error) {
    if (error instanceof SessionError)
      return fail(
        error.message === "forbidden" ? 403 : 401,
        "owner_session_required"
      );
    if (!res.headersSent) fail(500, "service_unavailable");
    else res.end();
  }
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(4317, "127.0.0.1", resolve);
});
await mkdir(".local", { recursive: true, mode: 0o700 });
await writeFile(".local/owner-code", ownerCode + "\n", { mode: 0o600 });
await chmod(".local/owner-code", 0o600);
console.log(
  origin +
    "  Owner: /owner (code in apps/local-storefront/.local/owner-code; valid for one hour)"
);
