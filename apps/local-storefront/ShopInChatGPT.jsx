import React from "react";
import { pack } from "./copy.mjs";
import "./shop-in-chatgpt.css";

const labels = {
  "en-MY": ["Ask in ChatGPT", "Help me shop at"],
  "ms-MY": ["Tanya di ChatGPT", "Bantu saya membeli-belah di"],
  "zh-Hans-MY": ["到 ChatGPT 提问", "我想了解这家店的商品："],
  "ta-MY": ["ChatGPT இல் கேளுங்கள்", "இந்தக் கடையில் பொருள் வாங்க உதவுங்கள்:"],
};

export default function ShopInChatGPT({ shop, products, locale }) {
  const offers = products.filter(p => p.status === "published" && p.business_id === shop.id);
  if (shop.status !== "published" || !offers.length) return null;

  const [label, prompt] = labels[locale];
  const chat = new URL("https://chatgpt.com/");
  chat.searchParams.set("q", prompt + " " + shop.name + "\n" +
    offers.slice(0, 3).map(p => p.name + " · " + pack(locale, p)).join("\n"));
  return <a className="chat-shop-launch" href={chat.href} target="_blank" rel="noopener noreferrer">
    {label} <span aria-hidden="true">↗</span>
  </a>;
}
