import React, { useCallback, useEffect, useState } from "react";
import { pack, wording } from "./copy.mjs";

function total(amount) {
  return "RM" + (amount / 100).toFixed(2);
}

function OrderDetails({ order, locale }) {
  const t = key => wording(locale, key);
  return (
    <div className="order-details">
      <p>{order.product_name} · {t("revision")} {order.product_revision}</p>
      <p>{order.quantity} × {pack(locale, { ...order, price_minor: order.unit_price_minor })}</p>
      <p><b>{t("orderTotal")} · {total(order.total_minor)}</b></p>
    </div>
  );
}

export function BuyerOrder({ api, product, locale, refreshShop }) {
  const t = key => wording(locale, key);
  const route = "shops/" + product.business_id;
  const storageKey = "wk-order:" + product.business_id + ":" + product.id;
  const [quantity, setQuantity] = useState("1");
  const [review, setReview] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    async function restore() {
      setRestoring(true);
      setError("");
      let saved;
      try {
        saved = JSON.parse(sessionStorage.getItem(storageKey));
        if (saved?.receiptId) {
          const prior = await api(route + "/orders/" + saved.receiptId);
          if (active) setReceipt(prior);
        } else if (active && saved?.review) {
          setReview(saved.review);
          setAttempted(true);
        }
      } catch (e) {
        if (!active) return;
        if (saved?.receiptId) {
          if (["buyer_session_required", "not_found"].includes(e.message)) {
            sessionStorage.removeItem(storageKey);
            setError("orderSessionExpired");
          } else setError("orderReceiptUnavailable");
        }
      } finally {
        if (active) setRestoring(false);
      }
    }
    restore();
    return () => { active = false; };
  }, [api, route, storageKey, reload]);

  async function prepare(event) {
    event.preventDefault();
    const count = Number(quantity);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(count * product.price_minor)) {
      setError("invalidQuantity");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(route + "/buyer-session", "POST", {});
      const current = (await api(route)).products.find(p => p.id === product.id);
      if (!current || current.revision !== product.revision || current.availability === "out_of_stock") {
        setError("orderChanged");
        await refreshShop();
        return;
      }
      setReview({
        key: crypto.randomUUID(),
        order: {
          product_id: current.id, product_name: current.name, product_revision: current.revision,
          quantity: count, unit_price_minor: current.price_minor, total_minor: current.price_minor * count,
          currency: current.currency, unit: current.unit, quantity_per_unit: current.quantity_per_unit,
        },
      });
    } catch { setError("failure"); }
    finally { setBusy(false); }
  }

  async function submit() {
    setBusy(true);
    setError("");
    const { key, order } = review;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ review }));
      setAttempted(true);
      const result = await api(route + "/orders", "POST", {
        product_id: order.product_id, expected_revision: order.product_revision,
        quantity: order.quantity, confirmed: true,
      }, key);
      setReceipt(result);
      setReview(null);
      sessionStorage.setItem(storageKey, JSON.stringify({ receiptId: result.id }));
    } catch (e) {
      if (["revision_conflict", "product_unavailable", "not_found", "buyer_session_required"].includes(e.message)) {
        sessionStorage.removeItem(storageKey);
        setReview(null);
        setAttempted(false);
        setError(e.message === "buyer_session_required" ? "orderSessionExpired" : "orderChanged");
        await refreshShop();
      } else {
        setError("orderRetry");
      }
    } finally { setBusy(false); }
  }

  return (
    <div className="order-form">
      {error && <p role="alert">{t(error)}</p>}
      {restoring ? <p role="status">{t("loading")}</p> : error === "orderReceiptUnavailable" ? (
        <button className="secondary" onClick={() => setReload(n => n + 1)}>{t("refreshInbox")}</button>
      ) : receipt ? (
        <div aria-live="polite">
          <h3>{t("orderRequested")}</h3>
          <OrderDetails order={receipt} locale={locale} />
          <p>{t("enquiryReference")} · <code>{receipt.id}</code></p>
          <button className="secondary" onClick={() => {
            sessionStorage.removeItem(storageKey);
            setReceipt(null); setAttempted(false); setError("");
          }}>{t("newOrder")}</button>
        </div>
      ) : review ? (
        <div aria-live="polite">
          <h3>{t("reviewOrder")}</h3>
          <OrderDetails order={review.order} locale={locale} />
          <p>{t("awaitSeller")}</p>
          <div className="actions">
            <button disabled={busy} onClick={submit}>{t("sendOrder")}</button>
            {!attempted && <button disabled={busy} className="secondary" onClick={() => setReview(null)}>{t("editQuantity")}</button>}
          </div>
        </div>
      ) : product.availability !== "out_of_stock" && (
        <form onSubmit={prepare}>
          <label>{t("orderQuantity")}
            <input type="number" min="1" step="1" required value={quantity} onChange={e => setQuantity(e.target.value)} />
          </label>
          <button disabled={busy}>{t("reviewOrder")}</button>
        </form>
      )}
    </div>
  );
}

export function SellerOrders({ api, locale, onDenied }) {
  const t = key => wording(locale, key);
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true);
    setError(false);
    try { setOrders((await api("orders")).order_requests); }
    catch (e) {
      if (["unauthenticated", "forbidden", "owner_session_required"].includes(e.message)) onDenied();
      else setError(true);
    } finally { setBusy(false); }
  }, [api, onDenied]);
  useEffect(() => { load(); }, [load]);
  return (
    <section className="seller-inbox entry-panel" aria-labelledby="orders-heading">
      <header><h2 id="orders-heading">{t("orders")}</h2>
        <button className="secondary" onClick={load} disabled={busy}>{t("refreshInbox")}</button>
      </header>
      {error && <p role="alert">{t("failure")}</p>}
      {busy && <p role="status">{t("loading")}</p>}
      {orders?.length === 0 && <p>{t("emptyOrders")}</p>}
      <ul>{orders?.map(order => (
        <li key={order.id}>
          <h3>{t("orderRequested")}</h3>
          <OrderDetails order={order} locale={locale} />
          <p>{t("receivedAt")} · <time dateTime={order.created_at}>{new Date(order.created_at).toLocaleString(locale)}</time></p>
          <p>{t("enquiryReference")} · <code>{order.id}</code></p>
        </li>
      ))}</ul>
    </section>
  );
}
