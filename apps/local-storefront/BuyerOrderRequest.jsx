import React, { useEffect, useRef, useState } from "react";
import { wording } from "./copy.mjs";
import { shopperText, ringgit } from "./commerce-copy.mjs";
import "./commerce.css";

const sessionLost = {
  "en-MY": "Your guest session has ended. This request may already have reached the shop. Check with the seller before starting another.",
  "ms-MY": "Sesi tetamu anda telah tamat. Kedai mungkin sudah menerima permintaan ini. Semak dengan penjual sebelum menghantar permintaan lain.",
  "zh-Hans-MY": "访客会话已结束。店家可能已收到这次请求，请先向店家核实，再提交新的请求。",
  "ta-MY": "உங்கள் விருந்தினர் அமர்வு முடிந்தது. கோரிக்கை ஏற்கெனவே கடைக்குச் சென்றிருக்கலாம். புதிய கோரிக்கையை அனுப்பும் முன் விற்பனையாளரிடம் சரிபார்க்கவும்.",
};

const reviewText = {
  "en-MY": {
    quantity: "Quantity", box: "box", pack: "pack",
    label: (unit, size) => `Quantity (${unit} of ${size})`,
    next: "The seller will review your request after you send it.",
  },
  "ms-MY": {
    quantity: "Kuantiti", box: "kotak", pack: "pek",
    label: (unit, size) => `Kuantiti (${size} unit setiap ${unit})`,
    next: "Penjual akan menyemak permintaan anda selepas anda menghantarnya.",
  },
  "zh-Hans-MY": {
    quantity: "订购数量", box: "盒", pack: "包",
    label: (unit, size) => `订购数量（每${unit} ${size} 件）`,
    next: "提交后，商家会查看您的订购请求。",
  },
  "ta-MY": {
    quantity: "எண்ணிக்கை", box: "பெட்டி", pack: "பொட்டலம்",
    label: (unit, size) => `எண்ணிக்கை (${unit} ஒன்றில் ${size} பொருட்கள்)`,
    next: "நீங்கள் அனுப்பிய பிறகு விற்பனையாளர் உங்கள் கோரிக்கையைப் பரிசீலிப்பார்.",
  },
};

export default function BuyerOrderRequest({ product, api, locale }) {
  const t = key => shopperText(locale, key);
  const prefix = "shops/" + product.business_id;
  const suffix = product.business_id + "." + product.id;
  const receiptKey = "wk.receipt." + suffix;
  const attemptKey = "wk.order-attempt." + suffix;
  const [attempt, setAttempt] = useState(() => JSON.parse(sessionStorage.getItem(attemptKey)));
  const [receiptId, setReceiptId] = useState(() => sessionStorage.getItem(receiptKey));
  const [receipt, setReceipt] = useState(null);
  const [review, setReview] = useState(attempt);
  const [quantity, setQuantity] = useState(String(attempt?.quantity ?? 1));
  const [name,setName]=useState(attempt?.contact?.name ?? "");
  const [destination,setDestination]=useState(attempt?.contact?.destination ?? "");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const launch = useRef(null);

  useEffect(() => {
    if (!receiptId || receipt?.id === receiptId || review) return;
    let active = true;
    api(prefix + "/orders/" + receiptId)
      .then(result => { if (active) setReceipt(result); })
      .catch(() => { if (active) setError("error"); });
    return () => { active = false; };
  }, [api, prefix, receiptId, receipt, review]);

  async function enterReview() {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    setError("");
    try {
      await api(prefix + "/buyer-session", "POST", {});
      setQuantity("1"); setName(""); setDestination("");
      setReview({ revision: product.revision, price: product.price_minor, unit: product.unit, size: product.quantity_per_unit });
    } catch {
      setError("error");
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  }

  const count = Number(quantity);
  const valid = Number.isSafeInteger(count) && count >= 1 && count <= 99;
  async function send(event) {
    event.preventDefault();
    if (inFlight.current || !valid || !review) return;
    inFlight.current = true;
    setWorking(true);
    setError("");
    try {
      // Save the reviewed terms before delivery. Lost responses can be retried
      // across refresh with the original guest cookie, quantity and key.
      const sent = attempt ?? { ...review, quantity: count, contact:{name:name.trim(),destination:destination.trim()}, key: crypto.randomUUID() };
      sessionStorage.setItem(attemptKey, JSON.stringify(sent));
      setAttempt(sent);
      const result = await api(prefix + "/orders", "POST", {
        product_id: product.id, expected_revision: sent.revision,
        quantity: sent.quantity, confirmed: true, ...(sent.contact && {contact:sent.contact}),
      }, sent.key);
      sessionStorage.setItem(receiptKey, result.id);
      sessionStorage.removeItem(attemptKey);
      setAttempt(null);
      setName(""); setDestination(""); setReceipt(result);
      setReceiptId(result.id);
      setReview(null);
    } catch (e) {
      if (["invalid_contact","contact_required"].includes(e.message)) {
        sessionStorage.removeItem(attemptKey); setAttempt(null); setError("invalidContact");
      } else if (["revision_conflict", "product_unavailable", "not_found"].includes(e.message)) {
        sessionStorage.removeItem(attemptKey);
        setAttempt(null);
        setReview(null);
        setError("changed");
      } else {
        setError(e.message === "buyer_session_required" ? "sessionLost" : "failed");
      }
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  }

  const alert = error && <p role="alert">{error === "sessionLost" ? sessionLost[locale] : t(error)}</p>;
  if (!review && receiptId && !receipt) return <div className="order-receipt" role="status">
    {error ? <>{alert}<button onClick={() => window.location.reload()}>{t("reload")}</button></> : t("loading")}
  </div>;
  if (!review) return <div>
    {receipt && <div className="order-receipt" role="status"><strong>{t("sent")}</strong>
      <span>{t("ticket")} {receipt.id.slice(-8).toUpperCase()} · {ringgit(receipt.total_minor, locale)}</span>
      <span>{receipt.quantity} × {ringgit(receipt.unit_price_minor, locale)} · {wording(locale, "revision")} {receipt.product_revision}</span>
      <span>{t("pending")}</span></div>}
    <button ref={launch} className="order-start" disabled={working || product.availability === "out_of_stock"} onClick={enterReview}>{t("order")}</button>
    {alert}
  </div>;
  const text = reviewText[locale];
  // Older saved attempts have only price and revision. Use current packaging
  // for them only if it still belongs to the same reviewed revision.
  const sameRevision = review.revision === product.revision;
  const unit = review.unit ?? (sameRevision ? product.unit : null);
  const size = review.size ?? (sameRevision ? product.quantity_per_unit : null);
  const unitName = unit === "box" || unit === "pack" ? text[unit] : unit;
  return <form className="order-request" onSubmit={send}>
    <label>{unitName && size ? text.label(unitName, size) : text.quantity}<input autoFocus required type="number" inputMode="numeric" min="1" max="99" step="1"
      value={quantity} readOnly={Boolean(attempt) || working} onChange={e => setQuantity(e.target.value)} /></label>
    {(!attempt || attempt.contact) && <>
      <label>{t("buyerName")}<input autoComplete="name" required maxLength={100} value={name} readOnly={Boolean(attempt)||working} onChange={e=>setName(e.target.value)}/></label>
      <label>{t("buyerContact")}<input required autoCapitalize="none" maxLength={254} value={destination} readOnly={Boolean(attempt)||working} onChange={e=>setDestination(e.target.value)}/></label>
      <p>{t("contactUse")}</p>
    </>}
    {valid && <p>{count} × {ringgit(review.price, locale)} <strong>{t("total")} {ringgit(review.price * count, locale)}</strong></p>}
    <p>{wording(locale, "revision")} {review.revision}</p>
    {!attempt && <p>{text.next}</p>}
    {attempt && !working && !error && <p>{t("failed")}</p>}{alert}
    <div className="actions"><button disabled={working} type="submit">{t(working ? "wait" : attempt ? "retryOrder" : "send")}</button>
      {!attempt && <button disabled={working} className="secondary" type="button" onClick={() => {
        setReview(null); setError(""); requestAnimationFrame(() => launch.current?.focus());
      }}>{t("cancel")}</button>}</div>
  </form>;
}
