import React, { useEffect, useState } from "react";
import { mapDestination, publicDestination } from "./destinations.mjs";

export function Progress({ children }) {
  return (
    <>
      <p role="status" className="agent-status">
        {children}
      </p>
      <div className="import-progress" aria-busy="true">
        <div className="preview-skeleton" aria-hidden="true">
          <div className="skeleton-art" />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
        </div>
      </div>
    </>
  );
}

export function ShopLinkForm({
  t,
  url,
  onChange,
  busy,
  retry,
  heading,
  onSubmit,
}) {
  return (
    <form
      className="onboarding-source"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h2 ref={heading} tabIndex="-1">
        {t("askLink")}
      </h2>
      <p>{t("sourceHelp")}</p>
      <label>
        {t("source")}
        <input
          name="shop-url"
          type="url"
          disabled={busy}
          maxLength="2048"
          autoComplete="url"
          required
          value={url}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <button disabled={busy}>{t(retry ? "retry" : "readSource")}</button>
    </form>
  );
}

export function Illustration({ api, t, sourceUrl, productId, onDenied }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    api("setup/art", "POST", { source_url: sourceUrl, product_id: productId })
      .then(({ image_url }) => {
        if (!/^\/api\/setup\/art\/[a-f0-9]{64}\.png$/.test(image_url))
          throw Error("art_unavailable");
        if (active) setResult({ url: image_url });
      })
      .catch((error) => {
        if (!active) return;
        if (
          ["owner_session_required", "unauthenticated", "forbidden"].includes(
            error.message
          )
        )
          onDenied();
        else
          setResult({
            error:
              { art_rate_limited: "artRate", art_source_changed: "artChanged" }[
                error.message
              ] ?? "artError",
          });
      });
    return () => {
      active = false;
    };
  }, [api, productId, sourceUrl, attempt, onDenied]);
  if (!result) return <Progress>{t("artWorking")}</Progress>;
  if (result.error)
    return (
      <div className="source-art">
        <p role="status">{t(result.error)}</p>
        {result.error === "artChanged" ? (
          <a href={"/owner/setup#product=" + productId}>{t("returnPreview")}</a>
        ) : (
          <button
            className="secondary"
            onClick={() => setAttempt((n) => n + 1)}
          >
            {t("retry")}
          </button>
        )}
      </div>
    );
  return (
    <figure className="source-art">
      <img
        src={result.url}
        alt={t("artCaption")}
        onError={() => setResult({ error: "artError" })}
      />
      <figcaption>{t("artCaption")}</figcaption>
    </figure>
  );
}

export function MapFacts({ profile, observed = [], t }) {
  const approved =
    profile.business.status === "published"
      ? profile.business.links.filter((link) => mapDestination(link.url))
      : [];
  const privateMaps = observed.filter(
    (link) =>
      link.kind === "maps" &&
      mapDestination(link.value) &&
      !approved.some((a) => a.url === link.value)
  );
  return (
    <section className="shop-map">
      <h3>{t("mapTitle")}</h3>
      {approved.length ? (
        approved.map((link) => (
          <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
            {link.label} ↗
          </a>
        ))
      ) : (
        <p>{t("mapHidden")}</p>
      )}
      {privateMaps.map((link) => (
        <p key={link.value}>
          {t("mapObserved")} ·{" "}
          <a href={link.value} target="_blank" rel="noreferrer">
            {t("mapOpen")} ↗
          </a>
        </p>
      ))}
      <a href="/owner#links">{t("mapEdit")}</a>
    </section>
  );
}

export function SiteLink({ url }) {
  if (!publicDestination(url)) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {new URL(url).hostname} ↗
    </a>
  );
}

const stock = ["made_to_order", "in_stock", "out_of_stock"];
export function CandidateForm({
  preview,
  candidate,
  business,
  t,
  availabilityNames,
  busy,
  onSave,
}) {
  const p = candidate.fields,
    firstShop = business.status !== "published";
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name) => String(form.get(name) ?? "").trim();
    const price = value("price");
    const [rm, cents = ""] = price.split(".");
    const fields = {
      name: value("name"),
      description: value("description"),
      category: value("category"),
      price_minor: Number(rm) * 100 + Number(cents.padEnd(2, "0")),
      currency: "MYR",
      unit: value("unit"),
      quantity_per_unit: Number(value("quantity")),
      availability: value("availability"),
      media: [],
      tags: [],
    };
    onSave({
      candidate_index: candidate.candidate_index,
      fields,
      merchant: firstShop
        ? {
            name: value("merchantName"),
            description: value("merchantDescription"),
          }
        : null,
    });
  }
  return (
    <form className="onboarding-editor" onSubmit={submit}>
      <h3>{p.name}</h3>
      <p>{t("missingTerms")}</p>
      {firstShop && (
        <>
          <label>
            {t("merchantName")}
            <input
              name="merchantName"
              maxLength="160"
              required
              defaultValue={preview.merchant?.name?.value ?? ""}
            />
          </label>
          <label>
            {t("merchantDescription")}
            <textarea
              name="merchantDescription"
              maxLength="2048"
              defaultValue={preview.merchant?.description?.value ?? ""}
            />
          </label>
        </>
      )}
      <label>
        {t("name")}
        <input name="name" required maxLength="160" defaultValue={p.name} />
      </label>
      <label>
        {t("description")}
        <textarea
          name="description"
          maxLength="2048"
          defaultValue={p.description ?? ""}
        />
      </label>
      <label>
        {t("price")}
        <input
          name="price"
          inputMode="decimal"
          pattern="[0-9]{1,9}([.][0-9]{1,2})?"
          required
          defaultValue={
            p.price_minor === null ? "" : (p.price_minor / 100).toFixed(2)
          }
        />
      </label>
      <label>
        {t("shopUnit")}
        <input name="unit" required defaultValue={p.unit ?? ""} />
      </label>
      <label>
        {t("packSize")}
        <input
          name="quantity"
          type="text"
          inputMode="numeric"
          pattern="[1-9][0-9]{0,8}"
          required
          defaultValue={p.quantity_per_unit ?? ""}
        />
      </label>
      <label>
        {t("availability")}
        <select required name="availability" defaultValue="">
          <option value="" disabled>
            {t("chooseAvailability")}
          </option>
          {stock.map((v, i) => (
            <option key={v} value={v}>
              {availabilityNames[i]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("sellerCategory")}
        <input name="category" defaultValue={p.category ?? ""} />
      </label>
      <div className="actions">
        <button disabled={busy}>{t("savedPrivate")}</button>
      </div>
    </form>
  );
}
