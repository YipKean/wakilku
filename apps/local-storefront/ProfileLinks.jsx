import React, { useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";

const channels = ["social", "contact", "website", "marketplace", "custom"];
const channelKey = (kind) => (kind === "contact" ? "contactChannel" : kind);
export function publicDestination(value) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !/(^|\.)(linktr\.ee|linktree\.com)\.?$/i.test(url.hostname)
  );
}

export default function ProfileLinks({ locale, api, onDenied, refreshShop, requestedKind }) {
  const t = (key) => wording(locale, key);
  const [record, setRecord] = useState(null);
  const [links, setLinks] = useState([]);
  const [visibility, setVisibility] = useState("private");
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);
  const heading = useRef(null);
  const addFocus = useRef(false);
  const form = useRef(null);

  const request = useRef(requestedKind);
  const requestedFocus = useRef(null);
  function adopt(data) {
    setRecord(data);
    const rows = data.draft.links.map(link => ({ ...link, id: crypto.randomUUID() }));
    const kind = request.current;
    if (kind) {
      let row = rows.find(link => link.kind === kind);
      if (!row && rows.length < 50) {
        row = { id: crypto.randomUUID(), kind, label: t("section_" + kind), url: "" };
        rows.push(row);
      }
      requestedFocus.current = row?.id;
      request.current = null;
    }
    setLinks(rows);
    setVisibility(data.draft.location_visibility);
    setReview(null);
  }
  function fail(error) {
    if (
      ["owner_session_required", "unauthenticated", "forbidden"].includes(
        error.message
      )
    )
      onDenied();
    else if (
      /invalid_body|invalid_link|invalid_url|duplicate_link|aggregator_link|visibility|location|invalid_profile/.test(
        error.message
      )
    )
      setMessage("linkError");
    else setMessage(error.message);
  }
  useEffect(() => {
    let current = true;
    api("profile")
      .then((data) => {
        if (current) adopt(data);
      })
      .catch((error) => {
        if (current) fail(error);
      });
    return () => {
      current = false;
    };
  }, [version]);
  useEffect(() => {
    heading.current?.focus();
  }, [review, Boolean(record)]);
  useEffect(() => {
    if (requestedFocus.current) {
      document.getElementById("url-" + requestedFocus.current)?.focus();
      requestedFocus.current = null;
    }
    if (addFocus.current) {
      form.current?.querySelector("fieldset:last-of-type select")?.focus();
      addFocus.current = false;
    }
  }, [links]);
  const list = links.map(({ kind, label, url }) => ({ kind, label, url }));
  const dirty =
    record &&
    (JSON.stringify(list) !==
      JSON.stringify(
        record.draft.links.map(({ kind, label, url }) => ({
          kind,
          label,
          url,
        }))
      ) ||
      visibility !== record.draft.location_visibility);
  function edit(id, field, value) {
    setMessage("");
    setLinks(
      links.map((link) => (link.id === id ? { ...link, [field]: value } : link))
    );
  }
  async function run(fn) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }
  if (!record)
    return (
      <section className="profile-links">
        <p role="status">{t(message || "loading")}</p>
        {message && (
          <button
            onClick={() => {
              setMessage("");
              setVersion((v) => v + 1);
            }}
          >
            {t("retry")}
          </button>
        )}
      </section>
    );
  return (
    <section className="profile-links">
      {message && <p role="status">{t(message)}</p>}
      {review ? (
        <div className="profile-link-review review-card">
          <h2 tabIndex={-1} ref={heading}>
            {t("reviewLinks")}
          </h2>
          <p>
            {record.business.name} · {t("draftRevision")}{" "}
            {review.draft_revision}
          </p>
          <ul>
            {review.links.map((link, i) => (
              <li key={i}>
                <strong>{link.label}</strong> · {t(channelKey(link.kind))}
                <br />
                <a href={link.url} target="_blank" rel="noreferrer">
                  {link.url} ↗
                </a>
              </li>
            ))}
          </ul>
          {!review.links.length && <p>{t("emptyLinks")}</p>}
          <p>
            {t(
              review.location_visibility === "public"
                ? "visibleLocation"
                : "privateLocation"
            )}
          </p>
          <p>
            {t("expires")}{" "}
            {new Date(review.expires_at).toLocaleTimeString(locale)}
          </p>
          <div className="actions">
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { approval_id, expected_revision, draft_revision } =
                    review;
                  await api(
                    "profile/confirm",
                    "POST",
                    {
                      approval_id,
                      expected_revision,
                      draft_revision,
                      confirmed: true,
                    },
                    review.key
                  );
                  adopt(await api("profile"));
                  await refreshShop();
                  setMessage("savedLinks");
                })
              }
            >
              {t("confirmLinks")}
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setReview(null)}
            >
              {t("returnDraft")}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="profile-link-editor"
          ref={form}
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              if (
                list.some(
                  (link) => !publicDestination(link.url) || !link.label.trim()
                )
              )
                throw Error("invalid_link");
              await api("profile/draft", "PUT", {
                draft_revision: record.draft.revision,
                links: list,
                location_visibility: visibility,
              });
              adopt(await api("profile"));
              setMessage("saved");
            });
          }}
        >
          <h2 tabIndex={-1} ref={heading}>
            {t("editLinks")}
          </h2>
          <p>{t("privateLinks")}</p>
          {links.map((link, i) => (
            <fieldset key={link.id} disabled={busy}>
              <legend>
                {link.label || t("title")} · {i + 1}
              </legend>
              <label>
                {t("channel")}
                <select
                  value={link.kind}
                  onChange={(e) => edit(link.id, "kind", e.target.value)}
                >
                  {channels.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(channelKey(kind))}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("title")}
                <input
                  required
                  maxLength={160}
                  value={link.label}
                  onChange={(e) => edit(link.id, "label", e.target.value)}
                />
              </label>
              <label>
                {t("destination")}
                <input
                  type="url"
                  id={"url-" + link.id}
                  required
                  maxLength={2048}
                  value={link.url}
                  onChange={(e) => edit(link.id, "url", e.target.value)}
                />
              </label>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  setLinks(links.filter((row) => row.id !== link.id))
                }
              >
                {t("removeLink")}
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            className="secondary"
            disabled={busy || links.length >= 50}
            onClick={() => {
              addFocus.current = true;
              setLinks([
                ...links,
                {
                  id: crypto.randomUUID(),
                  kind: "website",
                  label: "",
                  url: "",
                },
              ]);
            }}
          >
            {t("addLink")}
          </button>
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={visibility === "public"}
              onChange={(e) =>
                setVisibility(e.target.checked ? "public" : "private")
              }
            />
            {t("publicLocation")}
          </label>
          <div className="actions">
            <button type="submit" disabled={!dirty || busy}>
              {t("save")}
            </button>
            <button
              type="button"
              disabled={dirty || busy}
              onClick={() =>
                run(async () => {
                  const card = await api("profile/review", "POST", {
                    expected_revision: record.business.revision,
                    draft_revision: record.draft.revision,
                  });
                  setReview({ ...card, key: crypto.randomUUID() });
                })
              }
            >
              {t("reviewLinks")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
