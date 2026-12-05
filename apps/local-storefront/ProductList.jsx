import React, { useRef, useState } from "react";

export default function ProductList({ products, api, t }) {
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef(null);
  const opener = useRef(null);

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const [ringgit, sen = ""] = form.get("price").split(".");
    const fields = {
      name: form.get("name").trim(),
      description: "",
      category: form.get("category").trim(),
      price_minor: Number(ringgit) * 100 + Number(sen.padEnd(2, "0")),
      unit: form.get("unit").trim(),
      quantity_per_unit: Number(form.get("size")),
      currency: "MYR",
      availability: "unknown",
      tags: [],
      media: [],
    };
    const content = JSON.stringify(fields);
    if (content !== attempt.current?.content) {
      attempt.current = { content, key: crypto.randomUUID() };
    }

    setSaving(true);
    setError("");
    try {
      const saved = await api("products", "POST", fields, attempt.current.key);
      location.assign("/owner#product=" + saved.product.id);
      setAdding(false);
    } catch (error) {
      setError(t(error.message));
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setAdding(false);
    requestAnimationFrame(() => opener.current?.focus());
  }

  return (
    <section className="commerce-panel">
      <h2>{t("productsList")} · {products.length}</h2>
      {adding ? (
        <form className="order-request" onSubmit={save}>
          <label>{t("name")}<input autoFocus name="name" required maxLength={120} /></label>
          <label>
            {t("price")}
            <input inputMode="decimal" name="price" required pattern="[0-9]+([.][0-9]{1,2})?" />
          </label>
          <label>{t("shopUnit")}<input name="unit" required maxLength={40} /></label>
          <label>
            {t("packSize")}
            <input type="number" min="1" step="1" name="size" defaultValue="1" required />
          </label>
          <label>{t("categoryLabel")}<input name="category" required /></label>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button disabled={saving}>{t("save")}</button>
            <button type="button" className="secondary" disabled={saving} onClick={cancel}>
              {t("cancelEntry")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <button ref={opener} onClick={() => setAdding(true)}>{t("addListing")}</button>
          <ul className="commerce-list">
            {products.map((product) => (
              <li key={product.id}>
                <a href={"/owner#product=" + product.id}>
                  <strong>{product.name}</strong><span>{t(product.status)}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
