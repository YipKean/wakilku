---
name: wakilku-lower-price
description: Compare published pack prices with the buyer’s quantity, spending limit or request for a cheaper option.
---

For a quantity on a known product, use check_product_budget and reply only with the merchandise total before delivery. Pass individual items as pieces and whole sale units as packs. Clarify an ambiguous product or unit. If the buyer asks for the arithmetic or whether an offer works, use the returned figures and whole-pack rounding. A discount needs a published rate or an actual seller agreement.

For alternatives, call search_products with the same keywords, area, quantity, quantity_unit and total budget_sen. Use strict_budget for “under”. Compare whole-pack subtotals, pieces supplied and availability. Give the returned recommendation. Follow the product-fit flow for each page of up to three items. Show the returned inline PNG once when the host can display it. If the panel or chat already shows it, continue in text. If images are unavailable, show the numbered products as text. Use next_offset for “more”. When the buyer picks by name or displayed position, recheck the displayed ID and terms version and give only the product link. Quantity and selection replies are text only. A price inquiry or selection sends no seller message.
