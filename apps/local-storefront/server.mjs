import { fileURLToPath } from "node:url";
import { commerceRoute, guestIdentity } from "./order-routes.mjs";
import { ArtError, privateArtwork } from "./preview-art.mjs";
import { createDecisionServer } from "../../packages/ai-core/server/decision-http.mjs";
import { createScreen } from "../../packages/ai-core/server/decisions.mts";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, chmod } from "node:fs/promises";
import { localPool, migrate } from "../../packages/business/dist/database.js";
import { fixture, seed } from "../../packages/business/dist/seed.js";
import {
  loadLavaaObservation,
  loadSourceDirectory,
  loadSourceLinks,
  provisionObservationDirectorySession,
} from "../../packages/business/source-observations.mjs";
import { cleanRehearsalProfile } from "../../packages/business/rehearsal-profile.mjs";
import {
  provisionSession,
  resolveSession,
  SessionError,
} from "../../packages/business/local-session.mjs";
import {
  createFirebaseSellerAuth,
  provisionFirebaseSellerMapping,
} from "../../packages/business/firebase-seller-auth.mjs";
import { storefrontProviderKey } from "./provider-config.mjs";
import { sellerDesk, DemoError, createProvider } from "./seller-desk.mjs";
import { createSellerServer } from "../../packages/business/seller-server.mjs";

const onboarding = process.env.WAKILKU_STOREFRONT_ONBOARDING === "1";
const candidate = process.env.WAKILKU_STOREFRONT_CANDIDATE === "1";
const proof = onboarding && process.env.WAKILKU_ONBOARDING_PROOF === "1";
const target = onboarding
  ? {
      port: proof ? 4321 : 4320,
      build: proof ? "./.local/onboarding-proof" : "./.local/onboarding",
      cookieName: proof ? "wk_setup_proof" : "wk_setup_owner",
      database: proof ? "wakilku_onboarding_proof" : "wakilku_onboarding",
    }
  : {
      port: candidate ? 4318 : 4317,
      build: candidate ? "./.local/candidate" : "./dist",
      cookieName: candidate ? "wk_candidate_owner" : "wk_owner",
      database: "wakilku_storefront",
    };
const { build, cookieName } = target;
const port = Number(process.env.WAKILKU_STOREFRONT_PORT || target.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid storefront port");
const sellerApiPort = Number(process.env.WAKILKU_SELLER_API_PORT ?? 0);
if (!Number.isInteger(sellerApiPort) || sellerApiPort < 0 || sellerApiPort > 65535)
  throw Error("Invalid seller API port");
const providerKey = await storefrontProviderKey();
const deskProvider = providerKey ? createProvider(providerKey) : undefined;
const artwork = privateArtwork(fileURLToPath(new URL("./.local/private-art/" + target.database + "/", import.meta.url)));
const origin = "http://127.0.0.1:" + port;
if (new URL(process.env.DATABASE_URL).pathname !== "/" + target.database)
  throw Error("Dedicated fixture database required");
const pool = localPool();
await migrate(pool);
if (onboarding) {
  const { seedOnboarding } =
    await import("../../packages/business/dist/seed.js");
  await seedOnboarding(pool);
} else {
  await seed(pool);
  await cleanRehearsalProfile(pool);
}
const lavaa = await loadLavaaObservation(pool);
const directory = await loadSourceDirectory(pool);
await loadSourceLinks(pool);
const sourceIds = [...new Set([...directory.datasetIds, lavaa.dataset_id])];
const projectId = "demo-wakilku";
if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099")
  throw Error("Local Auth Emulator required");
const firebaseSessions = createFirebaseSellerAuth({
  pool,
  projectId,
  mode: "emulator",
});
// Operator setup binds one fixed emulator UID to the existing seller membership.
await provisionFirebaseSellerMapping(pool, {
  projectId,
  uid: "wakilku-demo-seller",
  actorId: fixture.sellerId,
  businessId: fixture.businessId,
});
const rehearsal = process.env.WAKILKU_OPERATOR_REHEARSAL === "yes";
const ownerCode = rehearsal ? randomBytes(24).toString("hex") : null;
const deadline = Date.now() + 3600000;
const sessions = new Map();
const prune = setInterval(() => {
  for (const [key, value] of sessions)
    if (value.expiry <= Date.now()) sessions.delete(key);
}, 60000);
prune.unref();
await mkdir(".local", { recursive: true, mode: 0o700 });
if (providerKey && !process.env.WAKILKU_DECISION_EXTERNAL_TOKEN) {
  const externalToken = randomBytes(32).toString("base64url");
  const screening = createDecisionServer({ tokens: {external: externalToken}, screen: createScreen(providerKey) });
  await new Promise((resolve,reject) => {
    screening.once("error",reject);
    screening.listen(0,"127.0.0.1",resolve);
  });
  process.env.WAKILKU_DECISION_EXTERNAL_TOKEN = externalToken;
  process.env.WAKILKU_DECISION_PORT = String(screening.address().port);
}
const upstream = createSellerServer({
  enquiryDbPath: process.env.WAKILKU_ENQUIRY_DB ?? ".local/enquiries.sqlite",
  pool,
  allowedOrigin: origin,
  firebaseSessions,
});
await new Promise((resolve, reject) => {
  upstream.once("error", reject);
  upstream.listen(sellerApiPort, "127.0.0.1", resolve);
});
const product = "/v1/products/" + fixture.productId;
const seller = "/v1/seller/products/" + fixture.productId;
const routes = new Map([
  [
    "GET /api/shop",
    "/v1/public/businesses/" + fixture.businessId + "/catalogue",
  ],
  ["GET /api/owner", seller],
  ["GET /api/products", "/v1/seller/products"],
  ["POST /api/products", "/v1/seller/products"],
  ["GET /api/setup/claim", "/v1/seller/onboarding/claim"],
  ["POST /api/setup/claim", "/v1/seller/onboarding/claim"],
  ["POST /api/setup/review", "/v1/seller/onboarding/review"],
  ["POST /api/setup/confirm", "/v1/seller/onboarding/confirm"],
  ["GET /api/profile", "/v1/seller/business/profile"],
  ["PUT /api/profile/draft", "/v1/seller/business/profile/draft"],
  ["POST /api/profile/review", "/v1/seller/business/profile/review"],
  ["POST /api/profile/confirm", "/v1/seller/business/profile/confirm"],
  ["GET /api/sources", "/v1/source-observations"],
  ["GET /api/source", "/v1/source-observations/lavaa"],
  ["POST /api/import", seller + "/import"],
  ["POST /api/setup/imports", "/v1/seller/source-imports"],
  ["PUT /api/draft", seller + "/draft"],
  ...["review", "publish", "unpublish"].map((action) => [
    "POST /api/" + action,
    product + "/" + action,
  ]),
]);
// All target handlers verify the bearer membership and product/import ownership.
function setupTarget(method, path) {
  const id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  const source = new RegExp("^/api/setup/imports/(" + id + ")(/select)?$").exec(path);
  if (source && method === (source[2] ? "POST" : "GET"))
    return "/v1/seller/source-imports/" + source[1] + (source[2] || "");
  const product = new RegExp("^/api/setup/products/(" + id + ")(?:/(review|publish|unpublish|draft))?$").exec(path);
  if (!product || method !== (product[2] === "draft" ? "PUT" : product[2] ? "POST" : "GET")) return;
  if (product[2] === "draft") return "/v1/seller/products/" + product[1] + "/draft";
  return product[2] ? "/v1/products/" + product[1] + "/" + product[2] : "/v1/seller/products/" + product[1];
}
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
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" +
      (["/owner", "/owner/setup", "/owner/assistant", "/owner/orders"].includes(req.url)
        ? "; script-src 'self' https://apis.google.com; frame-src 'self' http://127.0.0.1:9099; connect-src 'self' http://127.0.0.1:9099"
        : "")
  );
  try {
    if (req.method === "GET" && req.headers.host === "localhost:" + port &&
        ["/", "/shops", "/owner", "/owner/setup", "/owner/assistant", "/owner/orders"].includes(req.url)) {
      res.writeHead(302, { Location: origin + req.url });
      res.end();
      return;
    }
    if ("http://" + req.headers.host !== origin)
      return fail(403, "invalid_host");
    const write = req.method !== "GET";
    if (
      write &&
      (req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json")
    )
      return fail(403, "origin_or_content_type");
    const sourceDetail =
      !write && /^\/api\/sources\/([a-z0-9-]{1,100})$/.exec(req.url);
    const inboxRoute = req.method === "GET"
      ? /^\/api\/(enquiries(?:\?before=[a-f0-9-]+)?)$/i.exec(req.url)
      : req.method === "POST" && /^\/api\/(enquiries\/[a-f0-9-]+\/handle)$/i.exec(req.url);
    const commerce = commerceRoute(req.method, req.url);
    const sellerOnly = req.url !== "/api/shop" && (!commerce || commerce.role === "seller");
    const target = sourceDetail
      ? "/v1/source-observations/" + sourceDetail[1]
      : (inboxRoute ? "/v1/seller/" + inboxRoute[1] : undefined) ?? commerce?.path ?? setupTarget(req.method, req.url) ?? routes.get(req.method + " " + req.url);
    if (!write && req.url === "/api/auth-options") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: { rehearsal } }));
      return;
    }
    const login =
      req.method === "POST" &&
      (req.url === "/api/google-login" ||
        (rehearsal && req.url === "/api/login"));
    const logout = req.method === "POST" && req.url === "/api/logout";
    const deskPath = /^\/api\/desk(?:\/products\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))?(\/action)?$/.exec(req.url);
    const deskRoute = deskPath && req.method === (deskPath[2] ? "POST" : "GET");
    const artFile = req.method === "GET" && /^\/api\/setup\/art\/([a-f0-9]{64})\.png$/.exec(req.url);
    const artRoute = artFile || (req.method === "POST" && req.url === "/api/setup/art");
    if (target || commerce || login || logout || deskRoute || artRoute) {
      const key = req.headers.cookie
        ?.split(/;\s*/)
        .find((c) => c.startsWith(cookieName + "="))
        ?.slice(cookieName.length + 1);
      const session = sessions.get(key);
      if (
        !login &&
        !logout &&
        sellerOnly &&
        (!session || session.expiry <= Date.now())
      )
        return fail(401, "owner_session_required");
      if (logout) {
        if (session?.google) await firebaseSessions.revoke(session.token);
        sessions.delete(key);
        res.setHeader(
          "Set-Cookie",
          cookieName + "=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0"
        );
        res.end("{}");
        return;
      }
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
      let guestAuthorization;
      if (commerce?.role === "issue" || commerce?.role === "buyer") {
        try {
          guestAuthorization = await guestIdentity({ pool, route: commerce, req, res, body, cookieName });
        } catch (error) {
          if (!(error instanceof SessionError)) throw error;
          return fail(error.message === "shop_unavailable" ? 404 : error.message === "forbidden" ? 403 : 401,
            error.message === "shop_unavailable" ? "shop_unavailable" : "buyer_session_required");
        }
        if (res.writableEnded) return;
      }
      if (login) {
        let input;
        try {
          input = JSON.parse(body);
        } catch {
          return fail(400, "invalid_json");
        }
        const google = req.url === "/api/google-login";
        let token, expiry;
        if (google) {
          if (typeof input?.idToken !== "string")
            return fail(400, "invalid_body");
          const issued = await firebaseSessions.exchange(input.idToken);
          if (issued.businessId !== fixture.businessId) {
            await firebaseSessions.revoke(issued.token);
            return fail(403, "forbidden");
          }
          token = issued.token;
          expiry = Date.parse(issued.expiresAt);
        } else {
          if (Date.now() >= deadline || input?.code !== ownerCode)
            return fail(403, "invalid_operator_code");
          token = await provisionSession(pool, "seller");
          expiry = Date.now() + 3600000;
        }
        const ownerSession = randomBytes(32).toString("hex");
        const observationBearer = await provisionObservationDirectorySession(
          pool,
          sourceIds
        );
        if (session?.google) await firebaseSessions.revoke(session.token);
        sessions.delete(key);
        sessions.set(ownerSession, {
          google,
          token,
          expiry,
          observationBearer,
        });
        res.setHeader(
          "Set-Cookie",
          cookieName +
            "=" +
            ownerSession +
            "; HttpOnly; SameSite=Strict; Path=/api; Max-Age=" +
            Math.floor((expiry - Date.now()) / 1000)
        );
        res.end("{}");
        return;
      }
      if (artRoute) {
        const claimResponse = await fetch(
          "http://127.0.0.1:" + upstream.address().port + "/v1/seller/onboarding/claim",
          { headers: { Authorization: "Bearer " + session.token } }
        );
        const claim = await claimResponse.json();
        if (!claimResponse.ok) return fail(claimResponse.status, claim.error.code);
        if (artFile) {
          const image = await artwork.read(claim.data, artFile[1]);
          res.writeHead(200, { "Content-Type": "image/png" });
          res.end(image);
        } else {
          let input;
          try {
            input = JSON.parse(body);
          } catch {
            return fail(400, "invalid_json");
          }
          if (typeof input?.source_url !== "string" ||
              (input.product_id !== undefined && typeof input.product_id !== "string") ||
              Object.keys(input).some(field => !["source_url", "product_id"].includes(field)))
            return fail(400, "invalid_body");
          const data = await artwork.ensure(claim.data, input.source_url, input.product_id);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ data }));
        }
        return;
      }
      if (deskRoute) {
        const authorization = "Bearer " + session.token;
        const context = await resolveSession(
          pool,
          authorization,
          firebaseSessions
        );
        if (context.businessId !== fixture.businessId)
          return fail(403, "forbidden");
        let input;
        if (write) {
          try {
            input = JSON.parse(body);
          } catch {
            return fail(400, "invalid_json");
          }
        }
        let activeProductId = deskPath[1] || session.activeDeskProduct;
        if (!activeProductId) {
          const response = await fetch("http://127.0.0.1:" + upstream.address().port + "/v1/seller/onboarding/claim", {
            headers: { Authorization: authorization },
          });
          const claim = await response.json();
          if (!response.ok) return fail(response.status, claim.error.code);
          const products = claim.data.products;
          const recent = products.filter(p => p.import?.source?.kind === "public_url")
            .sort((a, b) => (b.import.source.observed_at || "").localeCompare(a.import.source.observed_at || ""));
          activeProductId = (recent[0] || products.find(p => p.status === "published") || products[0])?.product_id;
          if (!activeProductId) return fail(404, "desk_no_product");
        }
        session.desks ??= new Map();
        if (write && !session.desks.has(activeProductId)) return fail(409, "desk_stale");
        const desk = session.desks.get(activeProductId) || sellerDesk({
          origin: "http://127.0.0.1:" + upstream.address().port,
          productId: activeProductId,
          shopId: context.businessId,
          actorId: context.actorId,
          provider: deskProvider,
        });
        const data = await desk.request(context, authorization, input);
        session.desks.set(activeProductId, desk);
        session.activeDeskProduct = activeProductId;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ data }));
        return;
      }
      const headers = {};
      if (target?.startsWith("/v1/source-observations")) {
        // The observation grant belongs to this operator. Check the seller session before using it.
        await resolveSession(pool, "Bearer " + session.token, firebaseSessions);
        headers.Authorization = "Bearer " + session.observationBearer;
      } else if (guestAuthorization) headers.Authorization = guestAuthorization;
      else if (sellerOnly)
        headers.Authorization = "Bearer " + session.token;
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
    const file = ["/", "/shops", "/owner", "/owner/setup", "/owner/assistant", "/owner/orders"].includes(
      req.url
    )
      ? "/index.html"
      : req.url;
    if (
      write ||
      (file !== "/index.html" &&
        !/^\/assets\/[\w.-]+\.(js|css|png|svg|jpg)$/.test(file))
    )
      return fail(404, "not_found");
    const data = await readFile(new URL(build + file, import.meta.url));
    res.writeHead(200, { "Content-Type": mime[file.split(".").pop()] });
    res.end(data);
  } catch (error) {
    if (error instanceof ArtError) return fail(error.status, error.message);
    if (error instanceof DemoError) {
      const code = /^[a-z_]+$/.test(error.message)
        ? error.message
        : "desk_rejected";
      return fail(error.status, code);
    }
    if (error instanceof SessionError)
      return fail(
        error.message === "forbidden" ? 403 : 401,
        error.message === "forbidden" ? "forbidden" : "owner_session_required"
      );
    if (!res.headersSent) fail(500, "service_unavailable");
    else res.end();
  }
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(port, "127.0.0.1", resolve);
});
if (rehearsal) {
  await mkdir(".local", { recursive: true, mode: 0o700 });
  const codeFile = onboarding ? ".local/" + target.database + "-owner-code" : ".local/owner-code";
  await writeFile(codeFile, ownerCode + "\n", { mode: 0o600 });
  await chmod(codeFile, 0o600);
}
console.log(origin + "  Owner: /owner (Firebase Auth Emulator)");
