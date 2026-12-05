import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "../../packages/ui/src/components/ui/button.jsx";
import { Card } from "../../packages/ui/src/components/ui/card.jsx";
import { wording, pack } from "./copy.mjs";
import SellerInbox from "./SellerInbox.jsx";
import ConnectedAssistant from "./ConnectedAssistant.jsx";
import { BuyerOrder, SellerOrders } from "./Orders.jsx";
import SourceDirectory from "./SourceDirectory.jsx";
import shopArt from "./ah-bakes-art.jpg";
import "../../output/virtual-connectors/shop-icons.js";
import logo from "../../assets/brand/logo.svg";
import ProfileLinks, { publicDestination } from "./ProfileLinks.jsx";
import { storefrontSections, storefrontSuggestions } from "./storefront-suggestions.mjs";
import "./style.css";

const OwnerLogin = React.lazy(() => import("./OwnerLogin.jsx"));
async function api(path, method = "GET", body, key) {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      ...(body && { "Content-Type": "application/json" }),
      ...(key && { "Idempotency-Key": key }),
    },
    body: body && JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error?.code || "Service unavailable");
  return value.data;
}
const labels = {
  "en-MY": [
    "English",
    "Service area",
    "Catalogue",
    "No products are currently listed.",
    "Shop links",
    "Made to order",
    "In stock",
    "Out of stock",
    "Ask about availability",
    "per",
    "pieces",
  ],
  "ms-MY": [
    "Bahasa Melayu",
    "Kawasan perkhidmatan",
    "Katalog",
    "Belum ada produk disenaraikan.",
    "Pautan kedai",
    "Dibuat mengikut tempahan",
    "Ada stok",
    "Kehabisan stok",
    "Tanya tentang ketersediaan",
    "setiap",
    "unit",
  ],
  "zh-Hans-MY": [
    "简体中文",
    "服务地区",
    "商品目录",
    "暂无在售商品。",
    "店铺链接",
    "接单后制作",
    "有货",
    "缺货",
    "请咨询库存",
    "每",
    "件",
  ],
  "ta-MY": [
    "தமிழ்",
    "சேவைப் பகுதி",
    "பொருட்கள்",
    "தற்போது பொருட்கள் பட்டியலிடப்படவில்லை.",
    "கடை இணைப்புகள்",
    "ஆர்டரின் பேரில் தயாரிக்கப்படும்",
    "இருப்பில் உள்ளது",
    "இருப்பில் இல்லை",
    "இருப்பைக் கேட்கவும்",
    "ஒன்றுக்கு",
    "எண்ணிக்கை",
  ],
};
function Icon({ name }) {
  return (
    <span
      className="icon"
      dangerouslySetInnerHTML={{ __html: globalThis.ShopIcon(name) }}
    />
  );
}
const shopArtwork = { "00000000-0000-4000-8000-000000000001": shopArt };
const languageNames = {
  "ms-MY": "Bahasa",
  "en-MY": "Language",
  "zh-Hans-MY": "语言",
  "ta-MY": "மொழி",
};
function MerchantHeader({ shop, owner, locale, setLocale }) {
  const [failedArt, setFailedArt] = useState();
  const art = shopArtwork[shop?.id];
  const initials = shop?.name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("");
  return (
    <header className="merchant-head">
      {shop && (
        <div className="merchant-identity">
          {art && failedArt !== art ? (
            <img
              className="merchant-art"
              src={art}
              alt=""
              onError={() => setFailedArt(art)}
            />
          ) : (
            <span className="merchant-initials" aria-hidden="true">
              {initials}
            </span>
          )}
          <div>
            <h1>{shop.name}</h1>
            <p>{owner ? wording(locale, "workspace") : shop.description}</p>
          </div>
        </div>
      )}
      <label className="locale-control">
        <svg
          viewBox="0 0 24 24"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18" />
        </svg>
        <span aria-hidden="true">
          {
            {
              "ms-MY": "BM",
              "en-MY": "EN",
              "zh-Hans-MY": "中文",
              "ta-MY": "தமிழ்",
            }[locale]
          }
        </span>
        <select
          aria-label={languageNames[locale]}
          value={locale}
          onChange={(e) => setLocale(e.target.value)}
        >
          {["ms-MY", "en-MY", "zh-Hans-MY", "ta-MY"].map((id) => (
            <option key={id} value={id} lang={id}>
              {labels[id][0]}
            </option>
          ))}
        </select>
      </label>
    </header>
  );
}
function Buyer({ locale, catalogue, error, refreshShop }) {
  const t = labels[locale],
    shop = catalogue?.businesses[0];
  return (
    <>
      {error ? (
        <p role="alert">{wording(locale, "failure")}</p>
      ) : !catalogue ? (
        <p>{wording(locale, "loading")}</p>
      ) : !shop ? (
        <p>{wording(locale, "closed")}</p>
      ) : (
        <>
          {shop.service_area && (
            <p className="service-area">
              <Icon name="location" /> <b>{t[1]}</b> · {shop.service_area}
            </p>
          )}
          <section className="shop-catalogue" aria-label={t[2]}>
            {!catalogue.products.length && <p>{t[3]}</p>}
            {catalogue.products.map((p) => (
              <article className="shop-offer" key={p.id}>
                <div className="offer-copy">
                  <h2>{p.name}</h2>
                  <p>{p.description}</p>
                </div>
                <div className="offer-terms">
                  <p>
                    <strong>{pack(locale, p)}</strong>
                  </p>
                  <p>
                    {
                      t[
                        {
                          made_to_order: 5,
                          in_stock: 6,
                          out_of_stock: 7,
                          unknown: 8,
                        }[p.availability]
                      ]
                    }
                  </p>
                </div>
                <BuyerOrder api={api} product={p} locale={locale} refreshShop={refreshShop} />
              </article>
            ))}
          </section>
          {!!shop.links.length && (
            <section className="shop-resources" aria-label={t[4]}>
              <div className="resource-grid">
                {shop.links
                  .filter((l) => publicDestination(l.url))
                  .map((l) => (
                    <a key={l.kind + l.label + l.url} href={l.url}>
                      <Icon
                        name={
                          {
                            marketplace: "shop",
                            website: "external",
                          }[l.kind] || "link"
                        }
                      />{" "}
                      {l.kind === "contact" && l.label === "Contact seller"
                        ? wording(locale, "contact")
                        : l.label}{" "}
                      ↗
                    </a>
                  ))}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
const editable = [
  "name",
  "description",
  "category",
  "price_minor",
  "currency",
  "unit",
  "quantity_per_unit",
  "media",
  "tags",
  "availability",
];
function Owner({ locale, catalogue, refreshShop }) {
  const t = (k) => wording(locale, k);
  const [section, setSection] = useState(() => ({
    "/owner/orders": "orders", "/owner/assistant": "assistant",
  })[location.pathname] ?? "shop");
  const [requestedKind, setRequestedKind] = useState(null);
  const sectionPlan = storefrontSections(catalogue?.businesses[0], catalogue?.products);
  function openLinks(kind = null) {
    setRequestedKind(kind);
    setSection("links");
  }
  const onDenied = React.useCallback(() => {
    setRecord(null);
    setLocked(true);
    setEditing(false);
    setReview(null);
    setSection("shop");
    setFields(null);
    setSource("");
    setNotice("owner_session_required");
  }, []);
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(""),
    [source, setSource] = useState("");
  const [record, setRecord] = useState(),
    [locked, setLocked] = useState(false);
  const [fields, setFields] = useState(),
    [review, setReview] = useState(),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const pendingFocus = React.useRef(null);
  const suggestions = storefrontSuggestions({
    business: catalogue?.businesses[0],
    products: catalogue?.products,
  }).filter((key) =>
    ["catalogue", "productDetails", "productUnits"].includes(key)
  );
  useEffect(() => {
    if (editing && pendingFocus.current) {
      document.getElementById(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
  }, [editing]);
  function visitSuggestion(key) {
    if (key === "shopLinks") {
      setSection("links");
      return;
    }
    pendingFocus.current =
      key === "productUnits"
        ? "listing-unit"
        : key === "catalogue"
          ? "listing-name"
          : "listing-description";
    setEditing(true);
  }
  const reviewHeading = React.useRef(null);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);
  async function load() {
    const current = await api("owner");
    setLocked(false);
    setRecord(current);
    setPrice((current.draft.data.price_minor / 100).toFixed(2));
    setReview(null);
    setFields(
      Object.fromEntries(editable.map((k) => [k, current.draft.data[k]]))
    );
  }
  async function run(fn) {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setNotice(e.message);
      if (
        ["owner_session_required", "unauthenticated", "forbidden"].includes(
          e.message
        )
      ) {
        setLocked(true);
        setRecord(null);
      }
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    run(load);
  }, []);
  const published = record?.product.status === "published";
  const action = published ? "withdraw" : "publish";
  const dirty =
    record &&
    (price !== (record.draft.data.price_minor / 100).toFixed(2) ||
      editable.some(
        (k) =>
          JSON.stringify(record.draft.data[k]) !== JSON.stringify(fields[k])
      ));
  const edit = (k, v) => {
    setReview(null);
    setFields({ ...fields, [k]: v });
  };
  return (
    <>
      <p role="status">
        {notice && notice !== "owner_session_required" && t(notice)}
      </p>
      {locked && (
        <React.Suspense fallback={<p>{t("loading")}</p>}>
          <OwnerLogin
            locale={locale}
            t={t}
            api={api}
            busy={busy}
            run={run}
            load={load}
          />
        </React.Suspense>
      )}
      <div className="owner-links">
        <a href="/">{t("public")} ↗</a>
        {record && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("logout", "POST", {});
                setRecord(null);
                setFields(null);
                setReview(null);
                setEditing(false);
                setSection("shop");
                setSource("");
                setLocked(true);
              })
            }
          >
            {t("logout")}
          </button>
        )}
      </div>
      {record && (
        <nav className="workspace-tabs" aria-label={t("workspace")}>
          {Object.entries({shop: "manageListing", assistant: "sellerAssistant", enquiries: "enquiries", orders: "orders", sources: "allSources"}).map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-current={
                section === key || (section === "links" && key === "shop")
                  ? "page"
                  : undefined
              }
              onClick={() => {
                setSection(key);
                const path = ["assistant", "orders"].includes(key) ? "/owner/" + key : "/owner";
                window.history.replaceState(null, "", path);
                setReview(null);
                setNotice("");
              }}
            >
              {t(label)}
            </button>
          ))}
        </nav>
      )}
      {record && section === "links" && (
        <ProfileLinks
          requestedKind={requestedKind}
          locale={locale}
          api={api}
          onDenied={onDenied}
          refreshShop={refreshShop}
        />
      )}
      {record && section === "enquiries" && (
        <SellerInbox api={api} locale={locale} products={[record.product, ...(catalogue?.products ?? [])]} onDenied={onDenied} />
      )}
      {record && section === "assistant" && (
        <ConnectedAssistant api={api} locale={locale} productId={record.product.id} onDenied={onDenied} refreshShop={refreshShop} />
      )}
      {record && section === "orders" && (
        <SellerOrders api={api} locale={locale} onDenied={onDenied} />
      )}
      {record && section === "sources" && (
        <SourceDirectory api={api} locale={locale} onDenied={onDenied} />
      )}
      {record && section === "shop" && (
        <div className="owner-tasks">
          {!editing && (
            <>
              <Card className="listing-summary">
                <p>
                  {t("draft")} · {t("draftRevision")} {record.draft.revision}
                </p>
                <h2>{record.draft.data.name}</h2>
                <p>{pack(locale, record.draft.data)}</p>
                <Button onClick={() => setEditing(true)}>
                  {t("existing")} <Icon name="edit" />
                </Button>
              </Card>
              {sectionPlan && (
                <section className="store-improvements">
                  <h2>{t("improve")}</h2>
                  <label className="profile-progress">
                    <span>{sectionPlan.complete}/{sectionPlan.total} · {t("profileProgress")}</span>
                    <progress value={sectionPlan.complete} max={sectionPlan.total} />
                  </label>
                  {sectionPlan.missing.length > 0 && <>
                    <h3>{t("sectionHeading")}</h3>
                    <div className="section-options">
                      {sectionPlan.missing.map(kind => (
                        <button type="button" key={kind} onClick={() => openLinks(kind)}>
                          <span><strong>{t("section_" + kind)}</strong><small>{t("reason_" + kind)}</small></span>
                          <b>{t("addSection")} +</b>
                        </button>
                      ))}
                    </div>
                  </>}
                  <ul>
                    {suggestions.map((key) => (
                      <li key={key}>
                        <span>{t("tip_" + key)}</span>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => visitSuggestion(key)}
                        >
                          {t(key === "shopLinks" ? "editLinks" : "existing")}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {!suggestions.includes("shopLinks") && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => openLinks()}
                >
                  {t("editLinks")}
                </button>
              )}
              <form
                className="entry-panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await api("import", "POST", {
                      draft_revision: record.draft.revision,
                      source_url: source,
                      snapshot_id: "ah-bakes-v1",
                    });
                    await load();
                    setEditing(true);
                    setNotice("imported");
                  });
                }}
              >
                <h2>{t("importTitle")}</h2>
                <p>{t("sampleHelp")}</p>
                <div className="source-row">
                  <label>
                    {t("source")}
                    <input
                      required
                      type="url"
                      placeholder="https://ah-bakes.example/"
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                    />
                  </label>

                  <Button
                    type="button"
                    className="sample-fill"
                    aria-label={t("sample")}
                    onClick={() => setSource("https://ah-bakes.example/")}
                  >
                    <Icon name="link" /> {t("sample")}
                  </Button>
                </div>
                <div className="actions">
                  <Button aria-label={t("import")} disabled={busy || dirty}>
                    {t("import")} <Icon name="arrow" />
                  </Button>
                </div>
              </form>
            </>
          )}

          {editing && !review && (
            <Card>
              <h2>{t("draft")}</h2>
              <p>
                {t(record.product.status)} · {t("revision")}{" "}
                {record.product.revision} · {t("draftRevision")}{" "}
                {record.draft.revision}
              </p>
              <label>
                {t("name")}
                <input
                  id="listing-name"
                  value={fields.name}
                  onChange={(e) => edit("name", e.target.value)}
                />
              </label>
              <label>
                {t("description")}
                <textarea
                  id="listing-description"
                  value={fields.description}
                  onChange={(e) => edit("description", e.target.value)}
                />
              </label>
              <label>
                {t("price")}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => {
                    setReview(null);
                    setPrice(e.target.value);
                  }}
                />
              </label>
              <label>
                {t("shopUnit")}
                <input
                  id="listing-unit"
                  value={fields.unit}
                  onChange={(e) => edit("unit", e.target.value)}
                />
              </label>
              <label>
                {t("packSize")}
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={fields.quantity_per_unit ?? ""}
                  onChange={(e) =>
                    edit(
                      "quantity_per_unit",
                      e.target.value === "" ? null : Number(e.target.value)
                    )
                  }
                />
              </label>
              <p>
                {pack(locale, record.draft.data)} ·{" "}
                {
                  labels[locale][
                    {
                      made_to_order: 5,
                      in_stock: 6,
                      out_of_stock: 7,
                      unknown: 8,
                    }[record.draft.data.availability]
                  ]
                }{" "}
                · {t("mediaCount")} {record.draft.data.media.length}
              </p>
              {published && <p>{t("replace")}</p>}
              <div className="actions">
                <Button
                  disabled={busy || !dirty}
                  onClick={() =>
                    run(async () => {
                      if (!/^\d+(?:\.\d{1,2})?$/.test(price))
                        throw Error("money");
                      const [rm, sen = ""] = price.split(".");
                      await api("draft", "PUT", {
                        draft_revision: record.draft.revision,
                        fields: {
                          ...fields,
                          price_minor:
                            Number(rm) * 100 + Number(sen.padEnd(2, "0")),
                        },
                      });
                      await load();
                      setNotice("saved");
                    })
                  }
                >
                  {t("save")}
                </Button>
                <Button
                  aria-label={t(published ? "reviewWithdraw" : "reviewPublish")}
                  disabled={busy || dirty}
                  onClick={() =>
                    run(async () =>
                      setReview({
                        card: await api("review", "POST", {
                          action,
                          expected_revision: record.product.revision,
                          draft_revision: record.draft.revision,
                        }),
                        key: crypto.randomUUID(),
                      })
                    )
                  }
                >
                  <Icon name="review" />{" "}
                  {t(published ? "reviewWithdraw" : "reviewPublish")}
                </Button>
              </div>
              <button
                className="secondary"
                disabled={busy || dirty}
                onClick={() => {
                  setReview(null);
                  setEditing(false);
                }}
              >
                {t("backImport")}
              </button>
            </Card>
          )}
          {review && (
            <Card className="review-card">
              <h2 tabIndex={-1} ref={reviewHeading}>
                {t(
                  review.card.action === "publish"
                    ? "reviewPublish"
                    : "reviewWithdraw"
                )}
              </h2>
              <h3>{review.card.fields.name}</h3>
              <p>{review.card.fields.description}</p>
              <p>
                {pack(locale, review.card.fields)} ·{" "}
                {
                  labels[locale][
                    {
                      made_to_order: 5,
                      in_stock: 6,
                      out_of_stock: 7,
                      unknown: 8,
                    }[review.card.fields.availability]
                  ]
                }
              </p>
              <details>
                <summary>{t("details")}</summary>
                <pre>{JSON.stringify(review.card.fields, null, 2)}</pre>
              </details>
              <p>
                {t("revision")} {review.card.expected_revision} ·{" "}
                {t("draftRevision")} {review.card.draft_revision}.{" "}
                {t("expires")}{" "}
                {new Date(review.card.expires_at).toLocaleTimeString(locale)}.
              </p>
              <Button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const c = review.card;
                    await api(
                      c.action === "publish" ? "publish" : "unpublish",
                      "POST",
                      {
                        approval_id: c.approval_id,
                        expected_revision: c.expected_revision,
                        draft_revision: c.draft_revision,
                        confirmed: true,
                      },
                      review.key
                    );
                    await load();
                    await refreshShop();
                    setNotice(
                      c.action === "publish" ? "published" : "unpublished"
                    );
                  })
                }
              >
                {t(
                  review.card.action === "publish"
                    ? "confirmPublish"
                    : "confirmWithdraw"
                )}
              </Button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setReview(null)}
              >
                {t("returnDraft")}
              </button>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
function App() {
  const [locale, setLocale] = useState(() =>
    Object.hasOwn(labels, localStorage.getItem("wk-language"))
      ? localStorage.getItem("wk-language")
      : "ms-MY"
  );
  useEffect(() => {
    document.documentElement.lang = locale;
    localStorage.setItem("wk-language", locale);
  }, [locale]);

  const owner = ["/owner", "/owner/orders", "/owner/assistant"].includes(location.pathname);
  const [catalogue, setCatalogue] = useState(),
    [error, setError] = useState("");
  const refreshShop = React.useCallback(async () => {
    try {
      setCatalogue(await api("shop"));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    refreshShop();
  }, [refreshShop]);
  return (
    <div className={owner ? "owner-workspace" : "shop-front"}>
      <MerchantHeader
        shop={catalogue?.businesses[0]}
        owner={owner}
        locale={locale}
        setLocale={setLocale}
      />
      {owner ? (
        <>
          {error && <p role="alert">{wording(locale, "failure")}</p>}
          <Owner
            locale={locale}
            catalogue={catalogue}
            refreshShop={refreshShop}
          />
        </>
      ) : (
        <Buyer locale={locale} catalogue={catalogue} error={error} refreshShop={refreshShop} />
      )}
      <footer>
        <img src={logo} width="82" height="20" alt="WakilKu" />
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
