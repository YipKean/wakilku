import React, { useState } from "react";
import { pack } from "./copy.mjs";
import "./shop-in-chatgpt.css";

const copy = {
  "en-MY": ["Ask in ChatGPT", "Copy these prices, then paste them into a new chat.", "Copy shop details", "Copied", "Select the text below to copy it.", "Open ChatGPT"],
  "ms-MY": ["Tanya di ChatGPT", "Salin harga ini dan tampal dalam sembang baharu.", "Salin maklumat kedai", "Disalin", "Pilih teks di bawah untuk menyalinnya.", "Buka ChatGPT"],
  "zh-Hans-MY": ["到 ChatGPT 提问", "复制以下价格，再粘贴到新对话里。", "复制店铺信息", "已复制", "请选择下方文字并复制。", "打开 ChatGPT"],
  "ta-MY": ["ChatGPT இல் கேளுங்கள்", "இந்த விலைகளை நகலெடுத்து புதிய அரட்டையில் ஒட்டுங்கள்.", "கடை விவரங்களை நகலெடு", "நகலெடுக்கப்பட்டது", "கீழுள்ள உரையைத் தேர்ந்தெடுத்து நகலெடுக்கவும்.", "ChatGPT ஐத் திற"]
};

export default function ShopInChatGPT({ shop, products, locale }) {
  const [feedback, setFeedback] = useState("");
  const offers = products.filter(p => p.status === "published" && p.business_id === shop.id);
  if (shop.status !== "published" || !offers.length) return null;
  const [title, instructions, copyLabel, copied, manual, open] = copy[locale];
  const details = [shop.name, ...offers.map(p => p.name + " · " + pack(locale, p))].join("\n");
  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(details);
      setFeedback(copied);
    } catch {
      setFeedback(manual);
    }
  }
  return <details className="chat-shop">
    <summary>{title}</summary>
    <p>{instructions}</p>
    <p className="chat-shop-request" style={{whiteSpace:"pre-line"}}>{details}</p>
    <button type="button" onClick={copyDetails}>{copyLabel}</button>
    <span role="status">{feedback}</span>
    <p><a className="chat-shop-launch" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">{open} ↗</a></p>
  </details>;
}
