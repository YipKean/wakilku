import React, { useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";

import {
  fixtureDestination,
  mapDestination,
  publicDestination,
} from "./destinations.mjs";
export { publicDestination } from "./destinations.mjs";

const channels = ["social", "contact", "website", "marketplace", "custom"];
const channelKey = (kind) => (kind === "contact" ? "contactChannel" : kind);

export default function ProfileLinks({
  locale,
  api,
  onDenied,
  refreshShop,
  requestedKind,
}) {
  const t = (key) => wording(locale, key);
  const [record, setRecord] = useState(null);
  const [links, setLinks] = useState([]);
  const [visibility, setVisibility] = useState("private");
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState({});
  const [version, setVersion] = useState(0);
  const heading = useRef(null);
  const addFocus = useRef(false);
  const form = useRef(null);

  const request = useRef(requestedKind);
  const requestedFocus = useRef(null);
  function adopt(data, initial = false) {
    setRecord(data);
    const rows = data.draft.links
      .filter((link) => !fixtureDestination(link.url))
      .map((link) => ({ ...link, id: crypto.randomUUID() }));
    const kind = request.current;
    if (kind) {
      let row = rows.find((link) => link.kind === kind);
      if (!row && rows.length < 50) {
        row = {
          id: crypto.randomUUID(),
          kind,
          label: t("section_" + kind),
          url: "",
        };
        rows.push(row);
      }
      requestedFocus.current = row?.id;
      request.current = null;
    }
    if (initial && !rows.length && data.draft.revision === 1) {
      rows.push({
        id: crypto.randomUUID(),
        kind: "website",
        label: "",
        url: "",
      });
    }
    setLinks(rows);
    setVisibility(data.draft.location_visibility);
    setReview(null);
    setIssues({});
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
        if (current) adopt(data, true);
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
    setIssues({});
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
  async function submit() {
    if (busy) return;
    const problems = {},
      seen = new Set();
    const prepared = links.map(({ id, kind, label, url }) => {
      const raw = url.trim();
      const destination = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]|$)/i.test(raw)
        ? "https://" + raw
        : raw;
      if (!label.trim()) problems["label-" + id] = "linkNameRequired";
      if (!publicDestination(destination))
        problems["url-" + id] = "linkUrlRequired";
      else {
        const normalized = new URL(destination).href;
        if (seen.has(normalized)) problems["url-" + id] = "linkDuplicate";
        else if (mapDestination(normalized) && visibility !== "public")
          problems["map-consent"] = "mapConsentNeeded";
        seen.add(normalized);
      }
      return { kind, label: label.trim(), url: destination };
    });
    setIssues(problems);
    const first = Object.keys(problems)[0];
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    if (!dirty) {
      const card = await api("profile/review", "POST", {
        expected_revision: record.business.revision,
        draft_revision: record.draft.revision,
      });
      setReview({ ...card, key: crypto.randomUUID() });
      return;
    }
    await api("profile/draft", "PUT", {
      draft_revision: record.draft.revision,
      links: prepared,
      location_visibility: visibility,
    });
    adopt(await api("profile"));
    setMessage("privateSavedNext");
  }
  function issue(id) {
    return (
      issues[id] && (
        <small id={id + "-error"} role="alert">
          {t(issues[id])}
        </small>
      )
    );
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
      {message && (
        <p role="status">
          {t(message)}{" "}
          {["revision_conflict", "invalid_or_expired_approval"].includes(
            message
          ) && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setMessage("");
                setVersion((n) => n + 1);
              }}
            >
              {t("retry")}
            </button>
          )}
        </p>
      )}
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
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            run(submit);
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
                  id={"label-" + link.id}
                  aria-invalid={Boolean(issues["label-" + link.id])}
                  aria-describedby={
                    issues["label-" + link.id]
                      ? "label-" + link.id + "-error"
                      : undefined
                  }
                  maxLength={160}
                  value={link.label}
                  onChange={(e) => edit(link.id, "label", e.target.value)}
                />
                {issue("label-" + link.id)}
              </label>
              <label>
                {t("destination")}
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-invalid={Boolean(issues["url-" + link.id])}
                  aria-describedby={
                    issues["url-" + link.id]
                      ? "url-" + link.id + "-error"
                      : undefined
                  }
                  id={"url-" + link.id}
                  required
                  maxLength={2048}
                  value={link.url}
                  onChange={(e) => edit(link.id, "url", e.target.value)}
                />
                {issue("url-" + link.id)}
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
              id="map-consent"
              type="checkbox"
              aria-invalid={Boolean(issues["map-consent"])}
              aria-describedby={
                issues["map-consent"] ? "map-consent-error" : undefined
              }
              disabled={busy}
              checked={visibility === "public"}
              onChange={(e) => {
                setIssues({});
                setVisibility(e.target.checked ? "public" : "private");
              }}
            />
            {t("publicLocation")}
          </label>
          {issue("map-consent")}
          <div className="actions">
            <button type="submit" disabled={busy}>
              {t(dirty ? "save" : "reviewLinks")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
