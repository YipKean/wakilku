import React, { useCallback, useEffect, useRef, useState } from "react";
import { pack, wording } from "./copy.mjs";
import {
  CandidateForm,
  Illustration,
  MapFacts,
  Progress,
  ShopLinkForm,
  SiteLink,
} from "./ImportPreview.jsx";
import { publicDestination } from "./destinations.mjs";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const states = ["made_to_order", "in_stock", "out_of_stock", "unknown"];

function fragment(key) {
  const value = new URLSearchParams(location.hash.slice(1)).get(key);
  return uuid.test(value ?? "") ? value : null;
}

export default function SellerSetup({
  api,
  locale,
  setLocale,
  MerchantHeader,
  OwnerLogin,
  availabilityNames,
}) {
  const t = (key) => wording(locale, key);
  const [account, setAccount] = useState(null),
    [locked, setLocked] = useState(false);
  const [url, setUrl] = useState(""),
    [preview, setPreview] = useState(null);
  const [item, setItem] = useState(null),
    [candidateIndex, choose] = useState(null);
  const [approval, setApproval] = useState(null),
    [operation, setOperation] = useState("");
  const [notice, setNotice] = useState(""),
    [published, setPublished] = useState(false);
  const heading = useRef(null);
  const lock = useCallback(() => {
    setLocked(true);
    setAccount(null);
    setItem(null);
    setApproval(null);
    setPreview(null);
    choose(null);
    setUrl("");
    setPublished(false);
  }, []);
  async function run(fn, label = "request") {
    setOperation(label);
    setNotice("");
    try {
      await fn();
    } catch (error) {
      if (
        ["owner_session_required", "unauthenticated", "forbidden"].includes(
          error.message
        )
      )
        lock();
      else setNotice(error.message);
    } finally {
      setOperation("");
    }
  }
  async function readAccount() {
    const [claim, profile] = await Promise.all([
      api("setup/claim"),
      api("profile"),
    ]);
    if (claim.business_id !== profile.business.id) throw Error("forbidden");
    const result = { claim, profile };
    setAccount(result);
    setLocked(false);
    return result;
  }
  async function showItem(id, claim, receipt) {
    const data = await api("setup/products/" + id);
    const entry = claim.products.find((row) => row.product_id === id);
    if (
      !entry ||
      data.product.business_id !== claim.business_id ||
      !["curated_snapshot", "public_url"].includes(entry.import?.source.kind)
    )
      throw Error("not_found");
    if (!receipt && uuid.test(entry.import.source.import_id ?? "")) {
      // A different authorized seller may own the source job for this shop product.
      try {
        const job = await api("setup/imports/" + entry.import.source.import_id);
        if (job.selected?.product_id === id) {
          setPreview(job);
          receipt = job.selected;
        }
      } catch (error) {
        if (error.message !== "not_found") throw error;
      }
    }
    setItem({ ...data, source: receipt?.source ?? entry.import.source });
    setPublished(data.product.status === "published");
    setApproval(null);
  }
  async function load() {
    const { claim } = await readAccount();
    const importId = fragment("import"),
      productId = fragment("product");
    if (importId) {
      const job = await api("setup/imports/" + importId);
      setPreview(job);
      setUrl(job.requested_url ?? job.source?.url ?? "");
      if (job.selected)
        await showItem(job.selected.product_id, claim, job.selected);
    } else if (productId) await showItem(productId, claim);
  }
  useEffect(() => {
    run(load);
  }, []);
  const busy = Boolean(operation);
  const business = account?.profile.business;
  const candidate = preview?.candidates.find(
    (row) => row.candidate_index === candidateIndex
  );
  const stage = item
    ? approval
      ? "review"
      : "preview"
    : preview
    ? "results"
    : "source";
  useEffect(() => {
    heading.current?.focus();
  }, [stage]);
  function reset() {
    history.replaceState(null, "", location.pathname);
    setItem(null);
    setPreview(null);
    setApproval(null);
    setPublished(false);
    choose(null);
    setNotice("");
    setUrl("");
  }
  async function readPage() {
    if (!account.claim.claimed) {
      const claim = await api("setup/claim", "POST", {});
      setAccount({ ...account, claim });
    }
    const job = await api("setup/imports", "POST", { source_url: url.trim() });
    history.replaceState(null, "", "#import=" + job.import_id);
    setPreview(job);
    choose(null);
  }
  async function importSample() {
    const listing = await api("owner");
    if (listing.product.business_id !== account.claim.business_id) throw Error("forbidden");
    if (!account.claim.claimed) await api("setup/claim", "POST", {});
    await api("import", "POST", {
      draft_revision: listing.draft.revision, source_url: "https://ah-bakes.example/", snapshot_id: "ah-bakes-v1",
    });
    const { claim } = await readAccount();
    setPreview(null);
    history.replaceState(null, "", "#product=" + listing.product.id);
    await showItem(listing.product.id, claim);
  }
  async function saveAvailability(value) {
    const editable = ["name", "description", "category", "price_minor", "currency", "unit", "quantity_per_unit", "media", "tags", "availability"];
    const fields = Object.fromEntries(editable.map(key => [key, item.draft.data[key]]));
    await api("setup/products/" + item.product.id + "/draft", "PUT", {
      draft_revision: item.draft.revision, fields: { ...fields, availability: value },
    });
    const { claim } = await readAccount();
    await showItem(item.product.id, claim, preview?.selected);
  }
  async function saveCandidate(body) {
    const receipt = await api(
      "setup/imports/" + preview.import_id + "/select",
      "POST",
      body
    );
    setPreview({ ...preview, selected: receipt });
    const { claim } = await readAccount();
    await showItem(receipt.product_id, claim, receipt);
  }
  async function review() {
    const current = await readAccount();
    const id = item.product.id;
    const read = await api("setup/products/" + id);
    if (
      read.draft.revision !== item.draft.revision ||
      read.product.revision !== item.product.revision
    ) {
      await showItem(id, current.claim, preview?.selected);
      throw Error("revision_conflict");
    }
    const first = current.profile.business.status !== "published";
    const revisions = {
      expected_revision: read.product.revision,
      draft_revision: read.draft.revision,
    };
    const selection = first
      ? {
          ...revisions,
          product_id: id,
          expected_business_revision: current.profile.business.revision,
          profile_draft_revision: current.profile.draft.revision,
        }
      : revisions;
    const card = await api(
      first ? "setup/review" : "setup/products/" + id + "/review",
      "POST",
      first ? selection : { ...selection, action: "publish" }
    );
    setApproval({ card, selection, first, key: crypto.randomUUID() });
  }
  async function confirm() {
    const id = item.product.id;
    await api(
      approval.first ? "setup/confirm" : "setup/products/" + id + "/publish",
      "POST",
      {
        ...approval.selection,
        approval_id: approval.card.approval_id,
        confirmed: true,
      },
      approval.key
    );
    const { claim } = await readAccount();
    await showItem(id, claim, preview?.selected);
  }
  const product =
    approval?.card.product ?? approval?.card.fields ?? item?.draft.data;
  const sourceShop = approval?.card.business ?? item?.source.merchant_proposal;
  const imports =
    account?.claim.products.filter(
      (p) => ["curated_snapshot", "public_url"].includes(p.import?.source.kind)
    ) ?? [];
  const form = (
    <ShopLinkForm
      {...{ t, url, busy, heading }}
      retry={
        preview?.status === "read_failed" &&
        (!preview.requested_url || preview.requested_url === url.trim())
      }
      onChange={setUrl}
      onSubmit={() => run(readPage, "read")}
    />
  );
  return (
    <>
      <MerchantHeader
        shop={business}
        owner
        locale={locale}
        setLocale={setLocale}
        subtitle={t("sourceAgent")}
        guestTitle={t("setupShop")}
      />
      <div className="seller-onboarding">
        {notice && <p role="alert">{t(notice)}</p>}
        {locked ? (
          <React.Suspense fallback={<p>{t("loading")}</p>}>
            <OwnerLogin {...{ locale, t, api, busy, run, load }} />
          </React.Suspense>
        ) : !account ? (
          notice ? (
            <button onClick={() => run(load)}>{t("retry")}</button>
          ) : (
            <p role="status">{t("loading")}</p>
          )
        ) : (
          <>
            {!item && (!preview || preview.status !== "ready") && <>
              {form}
              {business.slug === "ah-bakes-demo" && <div className="actions">
                <button className="secondary" disabled={busy} onClick={() => run(importSample)}>{t("importSample")}</button>
                <a href="/owner">{t("manualDraft")}</a>
              </div>}
            </>}
            {operation === "read" ? (
              <Progress>
                {t("readingPage")} · {new URL(url).hostname}
              </Progress>
            ) : (
              !item &&
              preview && (
                <section className="source-candidates">
                  {preview.status === "ready" ? (
                    <>
                      <h2 ref={heading} tabIndex="-1">
                        {t("productFound")} · {preview.candidates.length}
                      </h2>
                      <SiteLink url={preview.source.url} />
                      {preview.candidates.map(({ candidate_index, fields }) => (
                        <article className="shop-offer" key={candidate_index}>
                          <div className="offer-copy">
                            <h3>{fields.name}</h3>
                            {fields.description && <p>{fields.description}</p>}
                          </div>
                          <div className="offer-terms">
                            {fields.price_minor !== null && (
                              <strong>
                                RM{(fields.price_minor / 100).toFixed(2)}
                              </strong>
                            )}
                            <button
                              disabled={busy}
                              aria-pressed={candidateIndex === candidate_index}
                              onClick={() => {
                                choose(candidate_index);
                                requestAnimationFrame(() =>
                                  document
                                    .querySelector(".onboarding-editor input")
                                    ?.focus()
                                );
                              }}
                            >
                              {t("chooseProduct")}
                            </button>
                          </div>
                        </article>
                      ))}
                      {candidate && (
                        <CandidateForm
                          key={candidate.candidate_index}
                          {...{
                            preview,
                            candidate,
                            business,
                            t,
                            availabilityNames,
                            busy,
                          }}
                          onSave={(data) =>
                            run(() => saveCandidate(data), "save")
                          }
                        />
                      )}
                      {operation === "save" && (
                        <Progress>{t("savingItem")}</Progress>
                      )}
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={reset}
                      >
                        {t("anotherSource")}
                      </button>
                    </>
                  ) : (
                    <p role="status">
                      {t(
                        preview.status === "no_offers"
                          ? "noOffers"
                          : ["import_held", "import_blocked"].includes(preview.reason)
                          ? preview.reason
                          : preview.reason === "http_403"
                          ? "sourceBlocked"
                          : "readFailed"
                      )}
                    </p>
                  )}
                </section>
              )
            )}
            {item && (
              <section
                className={
                  approval ? "onboarding-review" : "onboarding-preview"
                }
              >
                <h2 tabIndex="-1" ref={heading}>
                  {t(
                    approval
                      ? approval.first
                        ? "reviewStore"
                        : "reviewPublish"
                      : "previewShop"
                  )}
                </h2>
                {sourceShop && (
                  <>
                    <h3>{sourceShop.name}</h3>
                    <p>{sourceShop.description}</p>
                  </>
                )}
                <SiteLink url={item.source.url} />
                <article className="shop-offer">
                  <div className="offer-copy">
                    <h3>{product.name}</h3>
                    <p>{product.description}</p>
                  </div>
                  <div className="offer-terms">
                    <strong>{pack(locale, product)}</strong>
                    <p>
                      {availabilityNames[states.indexOf(product.availability)]}
                    </p>
                  </div>
                </article>
                {product.category && (
                  <p>
                    {t("sellerCategory")} · {product.category}
                  </p>
                )}
                {approval ? (
                  <>
                    {product.tags.length > 0 && (
                      <p>{product.tags.join(" · ")}</p>
                    )}
                    {product.media.length > 0 && (
                      <details>
                        <summary>
                          {t("mediaCount")} · {product.media.length}
                        </summary>
                        <ul>
                          {product.media.map((m) => (
                            <li key={m.asset_id}>
                              {m.type} · {m.asset_id}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {approval.first && (
                      <>
                        <p>
                          {t(
                            approval.card.location_visibility === "public"
                              ? "visibleLocation"
                              : "privateLocation"
                          )}
                        </p>
                        {approval.card.business.links
                          .filter((l) => publicDestination(l.url))
                          .map((l) => (
                            <p key={l.url}>
                              {l.label} · <SiteLink url={l.url} />
                            </p>
                          ))}
                      </>
                    )}
                    <p>
                      {t("draftRevision")} {approval.selection.draft_revision} ·{" "}
                      {t("expires")}{" "}
                      {new Date(approval.card.expires_at).toLocaleTimeString(
                        locale
                      )}
                    </p>
                    <div className="actions">
                      <button disabled={busy} onClick={() => run(confirm)}>
                        {t(approval.first ? "confirmStore" : "confirmPublish")}
                      </button>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => setApproval(null)}
                      >
                        {t("returnPreview")}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p role="status">
                      {t(published ? "published" : "pendingItem")}
                    </p>
                    {item.source.kind === "curated_snapshot" && product.availability === "unknown" && (
                      <form onSubmit={event => {
                        event.preventDefault();
                        const value = new FormData(event.currentTarget).get("availability");
                        run(() => saveAvailability(value));
                      }}>
                        <label>{t("availability")}<select name="availability" required defaultValue="">
                          <option value="" disabled>{t("selectAvailability")}</option>
                          {states.slice(0, 3).map((value, i) => <option key={value} value={value}>{availabilityNames[i]}</option>)}
                        </select></label>
                        <button disabled={busy}>{t("save")}</button>
                      </form>
                    )}
                    {item.source.kind === "public_url" && <Illustration
                      key={item.product.id}
                      api={api}
                      t={t}
                      sourceUrl={item.source.url}
                      productId={item.product.id}
                      onDenied={lock}
                    />}
                    <MapFacts
                      profile={account.profile}
                      observed={preview?.discovered_links}
                      t={t}
                    />
                    <div className="actions">
                      {published ? (
                        <a href="/">{t("public")}</a>
                      ) : (
                        <button disabled={busy || (business.status !== "published" && product.availability === "unknown")} onClick={() => run(review)}>
                          {t(
                            business.status === "published"
                              ? "reviewPublish"
                              : "reviewStore"
                          )}
                        </button>
                      )}
                      <a href={"/owner#product=" + item.product.id}>
                        {t("adjustTerms")}
                      </a>
                      <a href={"/owner/assistant#product=" + item.product.id}>
                        {t("openDesk")}
                      </a>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={reset}
                      >
                        {t("anotherSource")}
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}
            {!item && !preview && imports.length > 0 && (
              <section>
                <h3>{t("previousProducts")}</h3>
                {imports.map((p) => (
                  <p key={p.product_id}>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          history.replaceState(
                            null,
                            "",
                            "#product=" + p.product_id
                          );
                          await showItem(p.product_id, account.claim);
                        })
                      }
                    >
                      {p.import.source.product_title || t("importSample")}
                    </button>
                  </p>
                ))}
              </section>
            )}
          </>
        )}
        <div className="owner-links">
          {account && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api("logout", "POST", {});
                  lock();
                })
              }
            >
              {t("logout")}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
