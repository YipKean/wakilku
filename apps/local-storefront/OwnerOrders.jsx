import React, { Suspense, useCallback, useEffect, useState } from "react";
import { shopperText, ringgit } from "./commerce-copy.mjs";
import { wording } from "./copy.mjs";
export default function OwnerOrders({
  api,
  locale,
  setLocale,
  MerchantHeader,
  OwnerLogin,
}) {
  const t = (key) => shopperText(locale, key);
  const [rows, setRows] = useState(null),
    [detail, setDetail] = useState(null),
    [shop, setShop] = useState(null),
    [locked, setLocked] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const run = useCallback(async (fn) => {
    setBusy(true);
    setError(false);
    try {
      await fn();
    } catch (e) {
      if (
        ["owner_session_required", "unauthenticated", "forbidden"].includes(
          e.message
        )
      ) {
        setRows(null);
        setShop(null);
        setDetail(null);
        setLocked(true);
      } else setError(true);
    } finally {
      setBusy(false);
    }
  }, []);
  const [orderId, setOrderId] = useState(() =>
    new URLSearchParams(location.hash.slice(1)).get("order")
  );
  function openOrder(id) {
    const params = new URLSearchParams(location.hash.slice(1));
    if (id) params.set("order", id);
    else params.delete("order");
    if (!id && history.state?.fromOrderList) {
      history.back();
      return;
    }
    if (id)
      history.pushState(
        { fromOrderList: true },
        "",
        location.pathname + "#" + params
      );
    else
      history.replaceState(
        null,
        "",
        location.pathname + (params.size ? "#" + params : "")
      );
    setOrderId(id);
    setDetail(null);
  }
  useEffect(() => {
    const change = () => {
      setDetail(null);
      setOrderId(new URLSearchParams(location.hash.slice(1)).get("order"));
    };
    window.addEventListener("popstate", change);
    return () => window.removeEventListener("popstate", change);
  }, []);
  useEffect(() => {
    if (!orderId || locked) return;
    let current = true;
    api("orders/" + encodeURIComponent(orderId))
      .then((result) => {
        if (current) setDetail(result);
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [api, orderId, locked]);
  const load = useCallback(async () => {
    const [orders, profile] = await Promise.all([
      api("orders"),
      api("profile"),
    ]);
    setRows(orders.order_requests);
    setShop(profile.business);
    setLocked(false);
  }, [api]);
  useEffect(() => {
    run(load);
  }, [run, load]);
  const date = (r) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kuala_Lumpur",
    }).format(new Date(r.created_at));
  const fields = detail && [
    ...(detail.contact ? [[t("customer"),detail.contact.name],[t("buyerContact"),detail.contact.destination]] : []),
    [t("ticket"), detail.id.slice(-8).toUpperCase()],
    [wording(locale, "revision"), detail.product_revision],
    [t("qty"), detail.quantity],
    [t("unit"), ringgit(detail.unit_price_minor, locale)],
    [t("total"), ringgit(detail.total_minor, locale)],
  ];
  return (
    <>
      <MerchantHeader
        owner
        shop={shop}
        guestTitle={t("orders")}
        subtitle={t("orders")}
        {...{ locale, setLocale }}
      />
      <main className="commerce-panel">
        {locked ? (
          <Suspense fallback={<p>{t("loading")}</p>}>
            <OwnerLogin
              {...{ locale, api, busy, run, load }}
              t={(k) => wording(locale, k)}
            />
          </Suspense>
        ) : (
          <>
            {error && <p role="alert">{t("error")}</p>}
            {(orderId && !detail && !error) || (!rows && !error) ? (
              <p role="status">{t("loading")}</p>
            ) : detail ? (
              <>
                <button className="secondary" onClick={() => openOrder(null)}>
                  ← {t("all")}
                </button>
                <h2>{detail.product_name}</h2>
                <p>
                  {date(detail)} · {t("pending")}
                </p>
                <dl>
                  {fields.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <>
                <div className="orders-bar">
                  <h2>
                    {t("all")}
                    {rows && " · " + rows.length}
                  </h2>
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() => run(load)}
                  >
                    {t("reload")}
                  </button>
                </div>
                {rows?.length === 0 && <p>{t("none")}</p>}
                <ul className="commerce-list">
                  {rows?.map((r) => (
                    <li key={r.id}>
                      <button disabled={busy} onClick={() => openOrder(r.id)}>
                        <strong>{r.product_name}</strong>
                        <b>{ringgit(r.total_minor, locale)}</b>
                        <span>
                          {t("ticket")} {r.id.slice(-8).toUpperCase()} ·{" "}
                          {r.quantity} × {r.unit}
                        </span>
                        <span>
                          {date(r)} · {t("pending")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
