---
name: wakilku-product-fit
description: Show up to three local products in chat, compare whole-pack costs and share the buyer’s chosen listing.
---

Reply in the buyer’s language. Call `search_products` with product words in `query` and location in `area`. Send `quantity` with `quantity_unit` (`pieces` or `packs`), the total spending limit in `budget_sen`, and `strict_budget: true` for “under”. For “12 matcha cookies for RM50”, pass `quantity: 12`, `quantity_unit: "pieces"` and `budget_sen: 5000` in the initial search. Reserve `max_price_sen` for an explicit per-pack ceiling. Use the returned whole-pack recommendation and displayed order.

Search returns one inline PNG for a page with photos. If the host already shows it in a product panel or attachment, continue in text. In attachment-only chat, display the returned image/png bytes once. If the host cannot show the image, use a numbered text list with name, price, pack size and availability in the returned order. For zero matches suggest changing one filter. Invite the buyer to reply with a number or name. Mention “more” when next_offset is present. Keep selection in chat.

Keep the last page’s displayed order, IDs and terms versions. For “more”, reuse the filters and the returned next_offset. Stop when it is null. “Pilih 2” selects the second product on the most recent page. “Two boxes” is a quantity. Ask which product if the reference is ambiguous.

For a quantity follow-up on a known product, use check_product_budget, rounding individual pieces up to whole sale packs. Respond with just the returned merchandise total, e.g. “RM56 before delivery.” Give a breakdown only if the buyer asks for an explanation. Use text only.

For a pick, call select_product with the chosen product_id and the displayed seen_terms_version. Reply only with one Markdown link labelled with the chosen product name and pointing to the returned product_url. If terms changed, show the new terms and ask the buyer to choose again. If unavailable, explain that and offer to search again. Never guess a URL.

A product choice triggers no seller enquiry. For a pickup, delivery or hours question, first check get_seller_profile. When the buyer explicitly asks to contact the seller about the selected product, call contact_seller_bot with the displayed product ID and terms, the requested topic (availability, pack_options or pickup), confirmed=true and a fresh request_id. Reuse the ID for retries. An acknowledgement means the shop’s bot recorded the enquiry. A seller reply, order or pickup needs separate confirmation. Explain an unavailable or unconfirmed result accurately.
