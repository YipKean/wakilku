import React, { useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";
import "./seller-chat.css";

const chatLabels = {
  "en-MY": ["You", "Sending…", "Write a message", "Seller menu", "Couldn’t get a reply. Your message is still here."],
  "ms-MY": ["Anda", "Menghantar…", "Tulis mesej", "Menu penjual", "Balasan belum diterima. Mesej anda masih di sini."],
  "zh-Hans-MY": ["你", "发送中…", "输入消息", "卖家菜单", "暂时无法获取回复。你的消息仍在输入框中。"],
  "ta-MY": ["நீங்கள்", "அனுப்பப்படுகிறது…", "செய்தி எழுதுங்கள்", "விற்பனையாளர் பட்டி", "பதில் கிடைக்கவில்லை. உங்கள் செய்தி இங்கே உள்ளது."],
};

export default function SellerDesk({ api, locale, setLocale, MerchantHeader, OwnerLogin }) {
  const product = new URLSearchParams(location.hash.slice(1)).get("product");
  const t = key => wording(locale, key);
  const [you, sending, placeholder, manage, turnError] = chatLabels[locale] || chatLabels["en-MY"];
  const base = product ? "desk/products/" + encodeURIComponent(product) : "desk";
  const [state, setState] = useState(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(null);
  const [saved, setSaved] = useState(null);
  const working = useRef(false);
  const composing = useRef(false);
  const log = useRef(null);
  const draftKey = useRef(null);
  function remember(text) {
    setMessage(text);
    if (!draftKey.current) return;
    try {
      if (text) sessionStorage.setItem(draftKey.current, text);
      else sessionStorage.removeItem(draftKey.current);
    } catch { /* Text stays in the composer when storage is unavailable. */ }
  }

  async function run(fn, action = "load") {
    if (working.current) return;
    working.current = true;
    setNotice("");
    setBusy(action);
    try {
      await fn();
    } catch (error) {
      if (["owner_session_required", "unauthenticated", "forbidden"].includes(error.message)) {
        setLocked(true);
        setState(null);
        remember("");
        setFailed(null);
        setSaved(null);
      }
      setNotice(error.message);
    } finally {
      working.current = false;
      setBusy("");
    }
  }
  async function load() {
    const next = await api(base);
    if (next.conversationId) {
      draftKey.current = "wk-unsent:" + next.conversationId;
      try { setMessage(sessionStorage.getItem(draftKey.current) || ""); } catch { /* Keep in-memory draft. */ }
    }
    setState(next);
    setLocked(false);
  }
  useEffect(() => { run(load); }, [base]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [state, busy, notice]);

  const submit = async (action, fields = {}) => {
    const revision = state.chat.revision;
    await run(async () => {
      if (action === "turn" && failed) {
        // A lost response may already have advanced this conversation.
        const current = await api(base);
        if (current.chat.revision !== failed.revision) {
          const latestSeller = current.messages.filter(row => row.role === "user").at(-1);
          if (latestSeller?.text === fields.text.trim()) remember("");
          setState(current);
          setFailed(null);
          return;
        }
      }
      try {
        const next = await api(base + "/action", "POST", { action, revision, ...fields });
        setState(next);
        if (action === "save") setSaved(next.listing.draftRevision);
        else if (action === "turn" || action === "reload") setSaved(null);
        setFailed(null);
        if (action === "turn") remember("");
      } catch (error) {
        if (action === "turn") setFailed({ revision });
        throw error;
      }
    }, action);
  };
  const send = () => {
    if (message.trim() && !working.current) {
      submit("turn", { text: message, questionId: state.chat.questionId });
    }
  };
  const listing = state?.listing;
  const workspaceProduct = listing?.id || product;
  const workspace = "/owner" + (workspaceProduct ? "#product=" + encodeURIComponent(workspaceProduct) : "");
  const returnHash = workspaceProduct ? "#product=" + encodeURIComponent(workspaceProduct) + "&from=assistant" : "#from=assistant";
  const ready = state?.chat.ready && !state.chat.pendingEdit;
  const option = state?.chat.options.length === 1 && state.chat.options[0];
  const canSave = ready && option && option.quantity && !option.weightGrams && !option.approximate;
  const canPrepare = listing?.status !== "published" && state?.shop.status === "published" && state.chat.reviewed;
  const approval = state?.card?.action === "publish" ? state.card : null;

  return <div className="seller-chat">
    <MerchantHeader shop={state?.shop} owner locale={locale} setLocale={setLocale} subtitle={t("sellerBot")} />
    {locked ? <React.Suspense fallback={<p role="status">{t("loading")}</p>}>
      {notice && !["owner_session_required", "unauthenticated"].includes(notice) && <p role="alert">{t(notice)}</p>}
      <OwnerLogin {...{ locale, t, api, busy: !!busy, run, load }} />
      <a href={workspace}>{t("workspace")}</a>
    </React.Suspense> : !state ? <div role="status">{notice ? <>
      <p>{t(notice)}</p><button onClick={() => run(load)}>{t("retry")}</button>
    </> : t("loading")}</div> :
      <section className="chat-thread" aria-labelledby="chat-listing">
        <header className="chat-context">
          <h2 id="chat-listing">{listing.name}</h2>
          <div className="chat-context-bar">
            <small>{t(listing.status)}</small>
            <details>
              <summary>{manage}</summary>
              <nav className="chat-tools" aria-label={t("workspace")}>
                <a href={workspace}>{t("workspace")}</a>
                <a href={"/owner/orders" + returnHash}>{t("ordersNav")}</a>
                <a href={"/owner/setup" + returnHash}>{t("setupShop")}</a>
                {state && <button disabled={!!busy} onClick={() => run(async () => {
                  await api("logout", "POST", {});
                  setState(null); remember(""); setFailed(null); setSaved(null); setLocked(true);
                })}>{t("logout")}</button>}
              </nav>
            </details>
          </div>
        </header>
        <div className="chat-scroll" ref={log} tabIndex={0} aria-label={t("sellerBot")}>
          <div role="log" aria-live="polite" aria-relevant="additions">
            {state.messages.map((row, i) => <div className={'chat-line chat-' + (row.role === "user" ? "user" : "assistant")} key={i}>
              <span className="chat-speaker">{row.role === "user" ? you : t("sellerBot")}</span>
              <p>{row.text}</p>
            </div>)}
          </div>
          {busy === "turn" && <><div className="chat-line chat-user"><span className="chat-speaker">{you}</span><p>{message}</p></div><p className="chat-status" role="status">{sending}</p></>}
          {state.chat.reviewed && <p className="chat-status">{t("deskReviewed")}</p>}
          {!approval && ready && !busy && !notice && <div className="chat-next">
            {canSave && saved !== listing.draftRevision && <button onClick={() => submit("save")}>{t("save")}</button>}
            {!state.chat.reviewed && <button onClick={() => submit("review")}>{t("deskReview")}</button>}
            {canPrepare && <button onClick={() => submit("prepare", { operation: "publish" })}>{t("reviewPublish")}</button>}
          </div>}
          {saved != null && <p role="status">{t("deskSaved")} · {saved}</p>}
          {approval && <article className="chat-approval">
            <h3>{t("reviewPublish")}</h3><p>{approval.text}</p>
            <button disabled={!!busy} onClick={() => submit("confirm", { key: approval.key, confirmed: true })}>{t("confirmPublish")}</button>
          </article>}
          {state.receipt && <p role="status">{state.receipt}</p>}
          {notice && <div role="alert" className="chat-error">
            <p>{failed ? turnError : t(notice)}</p>
            {notice === "desk_stale" ? <button disabled={!!busy} onClick={() => submit("reload")}>{t("deskReload")}</button> : failed ? <button disabled={!!busy} onClick={send}>{t("retry")}</button> :
              <button disabled={!!busy} onClick={() => run(load)}>{t("retry")}</button>}
          </div>}
        </div>
        <form className="chat-composer" onSubmit={event => { event.preventDefault(); send(); }}>
          <textarea value={message} rows={1} maxLength={4000} readOnly={busy === "turn"}
            aria-label={placeholder} placeholder={placeholder}
            onChange={event => { remember(event.target.value); setFailed(null); setNotice(""); }}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            onKeyDown={event => {
              if (event.key === "Enter" && !window.matchMedia("(pointer: coarse)").matches && !event.shiftKey && !event.nativeEvent.isComposing && !composing.current && event.nativeEvent.keyCode !== 229) {
                event.preventDefault(); send();
              }
            }}/>
          <button type="submit" disabled={!!busy || !message.trim()} aria-label={t("deskSend")} title={t("deskSend")}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5m-7 7 7-7 7 7"/></svg>
          </button>
        </form>
      </section>}
  </div>;
}
