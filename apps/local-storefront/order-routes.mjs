import {
  provisionGuestBuyerSession,
  resolveBuyerSession,
} from "../../packages/business/buyer-session.mjs";
import { SessionError } from "../../packages/business/local-session.mjs";

const id = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const guest = new RegExp(
  "^/api/shops/(" + id + ")/(buyer-session|orders)(?:/(" + id + "))?$"
);
const directory = new RegExp("^/api/shops(?:/(" + id + "))?$");
const sellerOrders = new RegExp("^/api/orders(?:/(" + id + "))?$");

export function commerceRoute(method, path) {
  const browse = directory.exec(path);
  if (method === "GET" && browse)
    return {
      role: "public",
      path: browse[1]
        ? "/v1/public/businesses/" + browse[1] + "/catalogue"
        : "/v1/public/businesses",
    };
  const orders = sellerOrders.exec(path);
  if (method === "GET" && orders)
    return {
      role: "seller",
      path: "/v1/seller/order-requests" + (orders[1] ? "/" + orders[1] : ""),
    };
  const entry = guest.exec(path);
  if (!entry) return;
  const [, shop, action, receipt] = entry;
  if (action === "buyer-session" && !receipt && method === "POST")
    return { role: "issue", shop };
  if (action !== "orders") return;
  if (receipt && method === "GET")
    return { role: "buyer", shop, path: "/v1/buyer/order-requests/" + receipt };
  if (!receipt && method === "POST")
    return {
      role: "buyer",
      shop,
      path: "/v1/buyer/businesses/" + shop + "/order-requests",
    };
}

export async function guestIdentity({
  pool,
  route,
  req,
  res,
  body,
  cookieName,
}) {
  const name = cookieName + "_guest";
  const token = req.headers.cookie
    ?.split(/;\s*/)
    .find((c) => c.startsWith(name + "="))
    ?.slice(name.length + 1);
  if (route.role === "issue") {
    let input;
    try {
      input = JSON.parse(body);
    } catch {}
    if (
      !input ||
      Array.isArray(input) ||
      typeof input !== "object" ||
      Object.keys(input).length
    ) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end('{"error":{"code":"invalid_body"}}');
      return;
    }
    let valid = false;
    if (token) {
      try {
        valid =
          (await resolveBuyerSession(pool, "Bearer " + token)).businessId ===
          route.shop;
      } catch (error) {
        if (!(error instanceof SessionError)) throw error;
      }
    }
    if (!valid) {
      const fresh = await provisionGuestBuyerSession(pool, route.shop);
      res.setHeader(
        "Set-Cookie",
        name +
          "=" +
          fresh +
          "; HttpOnly; SameSite=Strict; Max-Age=3600; Path=/api/shops/" +
          route.shop +
          "/"
      );
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end('{"data":{"ready":true}}');
    return;
  }
  const authorization = "Bearer " + (token || "");
  if (
    (await resolveBuyerSession(pool, authorization)).businessId !== route.shop
  )
    throw new SessionError("forbidden");
  return authorization;
}
