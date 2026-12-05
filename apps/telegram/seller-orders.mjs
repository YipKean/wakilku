import { readFile } from "node:fs/promises";

const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const day = 86400000;
const limit = 10;
const myTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kuala_Lumpur", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
});

export function orderWindow(end) {
  return { from: new Date(end - day).toISOString(), until: new Date(end).toISOString() };
}

export function sellerOrderReader(env, fetchImpl = fetch) {
  const requestsPath = "/v1/seller/order-requests";
  const path = env.WAKILKU_SELLER_ORDERS_PATH ||
    (env.WAKILKU_SELLER_SHOP_ID && env.WAKILKU_SELLER_SESSION_FILE && requestsPath);
  if (!path) return null;
  const origin = env.WAKILKU_SELLER_ORIGIN || "http://127.0.0.1:8790";
  const shop = env.WAKILKU_SELLER_SHOP_ID;
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin) || !/^\/v1\/seller\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(path) ||
      !uuid(shop) || !env.WAKILKU_SELLER_SESSION_FILE) throw new Error("invalid_order_configuration");

  return async ({ from, until }) => {
    const session = await readFile(env.WAKILKU_SELLER_SESSION_FILE, "utf8");
    const authorization = /^header = "Authorization: (Bearer [a-f0-9]{64})"$/.exec(session.trim())?.[1];
    if (!authorization) throw new Error("invalid_order_session");
    const url = new URL(path, origin);
    if (path !== requestsPath) url.search = new URLSearchParams({ from, until, limit: String(limit) });
    const res = await fetchImpl(url, { headers: { authorization, accept: "application/json" },
      redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error("orders_unavailable");
    const payload = await res.json();
    const { success } = payload;
    let data = payload.data;
    if (path === requestsPath) {
      if (success !== true || !Array.isArray(data?.order_requests)) throw new Error("invalid_order_summary");
      const rows = data.order_requests.map(row => {
        if (row?.business_id !== shop || row.status !== "requested" || !uuid(row.id) ||
            !Number.isFinite(Date.parse(row.created_at)) || row.currency !== "MYR" ||
            !Number.isSafeInteger(row.total_minor) || row.total_minor < 0) throw new Error("invalid_order_summary");
        return { business_id: shop, order_id: row.id, placed_at: row.created_at, currency: row.currency, total_sen: row.total_minor };
      }).filter(row => Date.parse(row.placed_at) >= Date.parse(from) && Date.parse(row.placed_at) < Date.parse(until))
        .sort((a, b) => Date.parse(b.placed_at) - Date.parse(a.placed_at));
      data = { business_id: shop, from, until, count: rows.length, orders: rows.slice(0, limit) };
    }
    if (success !== true || data?.business_id !== shop || data.from !== from || data.until !== until ||
        !Number.isSafeInteger(data.count) || data.count < 0 || !Array.isArray(data.orders) ||
        data.orders.length !== Math.min(data.count, limit)) throw new Error("invalid_order_summary");

    const heading = path === requestsPath ? "Buyer order requests" : "Buyer orders placed";
    const lines = [`${heading} · ${data.count}`, `${myTime.format(new Date(from))} to ${myTime.format(new Date(until))} MYT`];
    const seen = new Set();
    for (const row of data.orders) {
      const placed = Date.parse(row?.placed_at);
      if (row?.business_id !== shop || !uuid(row.order_id) || seen.has(row.order_id) || !Number.isFinite(placed) ||
          placed < Date.parse(from) || placed >= Date.parse(until) || row.currency !== "MYR" ||
          !Number.isSafeInteger(row.total_sen) || row.total_sen < 0) throw new Error("invalid_order_summary");
      seen.add(row.order_id);
      const sen = String(row.total_sen).padStart(3, "0");
      lines.push(`${row.order_id} · RM${sen.slice(0, -2)}.${sen.slice(-2)} · ${myTime.format(placed)}`);
    }
    if (data.count > limit) lines.push(`Showing the latest ${limit} orders.`);
    return lines.join("\n");
  };
}
