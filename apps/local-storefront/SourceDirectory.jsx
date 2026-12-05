import React, { useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";

function stateMessage(locale, error) {
  return wording(locale, error ? "failure" : "loading");
}

export default function SourceDirectory({ locale, api, onDenied }) {
  const t = (key) => wording(locale, key);
  const [stores, setStores] = useState(null),
    [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null),
    [error, setError] = useState(false);
  const [query, setQuery] = useState(""),
    [attempt, setAttempt] = useState(0);
  const searchField = useRef(null);
  const backFocus = useRef(null),
    detailTitle = useRef(null);
  useEffect(() => {
    let active = true;
    setError(false);
    setDetail(null);
    api(
      selected
        ? "sources/" + encodeURIComponent(selected.dataset_id)
        : "sources"
    )
      .then((data) => {
        if (!active) return;
        if (selected) setDetail(data);
        else setStores(data.stores);
      })
      .catch((e) => {
        if (!active) return;
        if (
          ["owner_session_required", "unauthenticated", "forbidden"].includes(
            e.message
          )
        )
          onDenied();
        else setError(true);
      });
    return () => {
      active = false;
    };
  }, [api, selected, attempt, onDenied]);
  useEffect(() => {
    if (selected) detailTitle.current?.focus();
    else if (backFocus.current) {
      document.getElementById("store-" + backFocus.current)?.focus();
      backFocus.current = null;
    }
  }, [selected]);
  const retry = (
    <button type="button" onClick={() => setAttempt((v) => v + 1)}>
      {t("retry")}
    </button>
  );
  if (selected)
    return (
      <section className="source-detail">
        <button
          className="directory-back secondary"
          onClick={() => {
            backFocus.current = selected.dataset_id;
            setSelected(null);
            setDetail(null);
            setError(false);
          }}
        >
          ← {t("allSources")}
        </button>
        <header className="source-detail-head">
          <h2 ref={detailTitle} tabIndex="-1">
            {selected.storefront_name}
          </h2>
          <p>
            {t("observed")} · {t("checked")}{" "}
            <time dateTime={selected.source_checked_on}>
              {selected.source_checked_on}
            </time>
          </p>
          {selected.locality_as_listed && <p>{selected.locality_as_listed}</p>}
        </header>
        {error ? (
          <div role="alert">
            {stateMessage(locale, true)} {retry}
          </div>
        ) : !detail ? (
          <p role="status">{stateMessage(locale, false)}</p>
        ) : (
          <>
            <a
              href={detail.observation.storefront_url}
              target="_blank"
              rel="noreferrer"
            >
              {t("visitSource")} ↗
            </a>
            {!!detail.evidence_links?.links.length && (
              <section className="observed-links">
                <h3>{t("observedLinks")}</h3>
                <ul>
                  {detail.evidence_links.links.map((link) => (
                    <li key={link.url}>
                      <a href={link.url} target="_blank" rel="noreferrer">
                        {link.label} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <ul className="source-products">
              {detail.observation.products.map((product, index) => {
                const money = (sen) =>
                  new Intl.NumberFormat(locale, {
                    style: "currency",
                    currency: detail.observation.currency,
                  }).format(sen / 100);
                return (
                  <li key={product.source_url + "-" + index}>
                    <h3>
                      <a
                        href={product.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {product.name} ↗
                      </a>
                    </h3>
                    {product.variants?.length ? (
                      <ul>
                        {product.variants.map((v) => (
                          <li key={v.name}>
                            {v.name}
                            {Number.isSafeInteger(v.price_minor) && (
                              <> · {money(v.price_minor)}</>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      Number.isSafeInteger(product.price_minor) && (
                        <strong>{money(product.price_minor)}</strong>
                      )
                    )}
                    {product.source_unit && (
                      <small>
                        {t("sourceUnit")} · {product.source_unit}
                      </small>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    );
  const search = query.trim().toLocaleLowerCase(locale);
  const matches = stores?.filter((s) =>
    [s.storefront_name, s.locality_as_listed].some((v) =>
      v?.toLocaleLowerCase(locale).includes(search)
    )
  );
  return (
    <section className="source-directory">
      <header>
        <h2>{t("allSources")}</h2>
        <p>{t("directoryScope")}</p>
      </header>
      <label>
        {t("findStore")}
        <input
          ref={searchField}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {error ? (
        <div role="alert">
          {stateMessage(locale, true)} {retry}
        </div>
      ) : !matches ? (
        <p role="status">{stateMessage(locale, false)}</p>
      ) : (
        <>
          <p role="status">
            {t("storesFound")} · {matches.length}
          </p>
          {!matches.length && search && (
            <button
              type="button"
              className="directory-empty secondary"
              onClick={() => {
                setQuery("");
                searchField.current?.focus();
              }}
            >
              {t("clearSearch")}
            </button>
          )}
          <ul className="directory-list">
            {matches.map((s) => (
              <li key={s.dataset_id}>
                <button
                  id={"store-" + s.dataset_id}
                  className="directory-item"
                  onClick={() => {
                    setDetail(null);
                    setError(false);
                    setSelected(s);
                  }}
                >
                  <span>
                    <strong>{s.storefront_name}</strong>
                    {s.locality_as_listed && (
                      <small>{s.locality_as_listed}</small>
                    )}
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
