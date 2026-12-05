import React, { useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";
import "./connected-assistant.css";

const languages = ["ms-MY", "en-MY", "zh-Hans-MY", "ta-MY"];
const copy = {
  assistant: ["Pembantu penjual", "Seller assistant", "卖家助手", "விற்பனையாளர் உதவியாளர்"],
  you: ["Anda", "You", "你", "நீங்கள்"],
  message: ["Perubahan pada produk ini", "What would you like to change?", "你想怎样修改商品？", "எதை மாற்ற விரும்புகிறீர்கள்?"],
  send: ["Hantar", "Send", "发送", "அனுப்பு"],
  review: ["Sahkan butiran draf", "Confirm draft details", "确认草稿详情", "வரைவின் விவரங்களை உறுதிசெய்"],
  reviewed: ["Butiran draf disahkan.", "Draft details confirmed.", "草稿详情已确认。", "வரைவின் விவரங்கள் உறுதிசெய்யப்பட்டன."],
  reload: ["Muat semula draf tersimpan", "Reload saved draft", "重新载入已保存的草稿", "சேமித்த வரைவை மீண்டும் ஏற்று"],
  reloadHelp: ["Gantikan perubahan sembang dengan draf tersimpan.", "Replace the chat edits with the saved draft.", "用已保存的草稿替换对话中的修改。", "உரையாடல் மாற்றங்களுக்குப் பதிலாகச் சேமித்த வரைவை ஏற்றவும்."],
  firstRelease: ["Terbitkan kedai dahulu di ruang penjual.", "Publish the shop from seller setup first.", "请先在卖家设置中发布店铺。", "முதலில் விற்பனையாளர் அமைப்பில் கடையை வெளியிடுங்கள்."],
  reviewTitle: ["Semak penyenaraian", "Review listing", "核对商品信息", "பொருளின் விவரங்களைச் சரிபார்க்கவும்"],
};

export default function ConnectedAssistant(props) {
  return <ProductConversation key={props.productId} {...props} />;
}

function ProductConversation({ api, locale, productId, onDenied, refreshShop }) {
  const t = key => copy[key]?.[languages.indexOf(locale)] ?? wording(locale, key);
  const path = "desk/products/" + productId;
  const [desk, setDesk] = useState(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef(false), pending = useRef(false), reviewHeading = useRef(null);

  function report(e) {
    if (["owner_session_required", "unauthenticated", "forbidden"].includes(e.message)) return onDenied();
    const key = {
      desk_stale: "revision_conflict", revision_conflict: "revision_conflict",
      invalid_or_expired_approval: "invalid_or_expired_approval", desk_first_release: "firstRelease",
    }[e.message];
    setError(key || "failure");
  }

  async function request(action, fields = {}) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = action
        ? await api(path + "/action", "POST", { action, revision: desk.chat.revision, ...fields })
        : await api(path);
      if (!active.current) return;
      setDesk(updated);
      if (action === "turn" || action === "reload") setText("");
      if (action === "save") setNotice("saved");
      if (action === "confirm") refreshShop?.();
    } catch (e) {
      if (active.current) report(e);
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }

  useEffect(() => {
    active.current = true;
    request();
    return () => { active.current = false; };
  }, [path]);
  useEffect(() => { if (desk?.card) reviewHeading.current?.focus(); }, [desk?.card?.key]);

  const chat = desk?.chat;
  const option = chat?.options[0];
  const exact = chat?.ready && !chat.pendingEdit && chat.options.length === 1 &&
    option.quantity && !option.weightGrams && !option.approximate;
  const published = desk?.listing.status === "published";
  const operation = published ? "withdraw" : "publish";
  return <section className="connected-assistant entry-panel" aria-labelledby="assistant-title">
    <header>
      <h2 id="assistant-title">{t("assistant")}</h2>
      {desk && <p>{desk.listing.name} · {t(desk.listing.status)}</p>}
    </header>
    {error && <p role="alert">{t(error)} <button type="button" className="secondary" disabled={busy} onClick={() => request()}>{t("retry")}</button></p>}
    {!desk && busy && <p role="status">{t("loading")}</p>}
    {desk && <>
      <ol className="assistant-messages" aria-label={t("assistant")} aria-live="polite" aria-relevant="additions">
        {desk.messages.map((entry, i) => <li key={desk.conversationId + "-" + i} data-role={entry.role}>
          <strong>{t(entry.role === "user" ? "you" : "assistant")}</strong>
          <p dir="auto">{entry.text}</p>
        </li>)}
      </ol>
      <form onSubmit={e => { e.preventDefault(); if (text.trim()) request("turn", { text: text.trim(), questionId: chat.questionId }); }}>
        <label htmlFor="assistant-message">{t("message")}</label>
        <textarea id="assistant-message" value={text} onChange={e => setText(e.target.value)} maxLength={4000} rows={2} disabled={busy} />
        <button type="submit" disabled={busy || !text.trim()}>{t("send")}</button>
      </form>
      <div className="assistant-actions">
        {chat.ready && !chat.pendingEdit && !chat.reviewed && <button disabled={busy} onClick={() => request("review")}>{t("review")}</button>}
        {exact && <button disabled={busy} onClick={() => request("save")}>{t("save")}</button>}
        {desk.shop.status === "published" && (published || (exact && chat.reviewed)) &&
          <button disabled={busy || chat.pendingEdit} onClick={() => request("prepare", { operation })}>{t(published ? "reviewWithdraw" : "reviewPublish")}</button>}
      </div>
      <p role="status">{notice ? t(notice) : desk.receipt || (chat.reviewed ? t("reviewed") : "")}</p>
      {desk.card && <section className="assistant-review">
        <h3 ref={reviewHeading} tabIndex={-1}>{t("reviewTitle")}</h3>
        <pre dir="auto">{desk.card.text}</pre>
        <button disabled={busy} onClick={() => request("confirm", { key: desk.card.key, confirmed: true })}>
          {t(desk.card.action === "withdraw" ? "confirmWithdraw" : "confirmPublish")}
        </button>
      </section>}
      <details><summary>{t("reload")}</summary>
        <p>{t("reloadHelp")}</p><button disabled={busy} onClick={() => request("reload")}>{t("reload")}</button>
      </details>
    </>}
  </section>;
}
