import React, { useCallback, useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";

export default function SellerInbox({ api, locale, products, onDenied }) {
  const t = key => wording(locale, key);
  const [entries, setEntries] = useState([]);
  const [before, setBefore] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const mounted = useRef(false);
  const run = useCallback(async action => {
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch (e) {
      if (!mounted.current) return;
      if (["owner_session_required", "unauthenticated", "forbidden"].includes(e.message)) onDenied();
      else setError(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [onDenied]);
  const load = useCallback(cursor => run(async () => {
    const page = await api(cursor ? "enquiries?before=" + cursor : "enquiries");
    if (!mounted.current) return;
    setEntries(current => cursor ? [...current, ...page.entries] : page.entries);
    setBefore(page.next_before);
    setLoaded(true);
  }), [api, run]);
  useEffect(() => {
    mounted.current = true;
    load();
    return () => { mounted.current = false; };
  }, [load]);

  function handle(id) {
    return run(async () => {
      const updated = await api("enquiries/" + id + "/handle", "POST", {});
      if (mounted.current) setEntries(current => current.map(entry => entry.request_id === id ? updated : entry));
    });
  }
  const names = new Map(products.map(product => [product.id, product.name]));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const time = iso => <time dateTime={iso}>{date.format(new Date(iso))}</time>;
  return (
    <section className="seller-inbox entry-panel" aria-labelledby="inbox-title">
      <header>
        <h2 id="inbox-title">{t("enquiries")}</h2>
        <button className="secondary" disabled={busy} onClick={() => load()}>{t("refreshInbox")}</button>
      </header>
      {error && <p role="alert">{t("failure")}</p>}
      {!loaded && busy && <p role="status">{t("loading")}</p>}
      {loaded && entries.length === 0 && <p>{t("emptyInbox")}</p>}
      <ul>
        {entries.map(entry => (
          <li key={entry.request_id}>
            <h3>{t("enquiry_" + entry.topic)}</h3>
            <p>{names.get(entry.product_id) ?? <>{t("productReference")} · <code>{entry.product_id}</code></>}</p>
            <p>{t("receivedAt")} · {time(entry.created_at)}</p>
            <p>{t("enquiryReference")} · <code>{entry.request_id}</code></p>
            <div role="status">{entry.handled_at && <span>{t("handled")} · {time(entry.handled_at)}</span>}</div>
            {!entry.handled_at && <button disabled={busy} onClick={() => handle(entry.request_id)}>{t("markHandled")}</button>}
          </li>
        ))}
      </ul>
      {before && <button disabled={busy} onClick={() => load(before)}>{t("olderEnquiries")}</button>}
    </section>
  );
}
