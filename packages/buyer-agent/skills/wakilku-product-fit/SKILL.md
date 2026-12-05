---
name: wakilku-product-fit
description: Find published WakilKu products that fit a buyer's quantity, budget, location or timing, and compare pack sizes when several products qualify.
---

Use WakilKu’s `search_products` with the buyer’s product keywords, service area and availability needs. Its price ceiling is inclusive and applies to one sale unit. Convert “under RM28 per box” to 2799 sen and “up to RM28 per box” to 2800 sen. For a total budget, check the cost of the full quantity.

Call `check_product_budget` for each candidate’s current product ID and requested quantity. Pass `quantity_unit: "pieces"` for individual items or `"packs"` for whole boxes. Put the total cap in `budget_sen` and use `strict_budget: true` for “under”. Report its pack count, pieces supplied and merchandise subtotal. At strict equality, explain that the subtotal reaches the cap and the buyer asked to stay below it.

Keep a hard quantity, date or spend cap when comparing options. When only one listing qualifies, evaluate that listing. If none qualify, explain the shortfall. Use `get_seller_profile` when pickup, delivery or opening hours affect the choice. Unknown fees leave an all-in budget unconfirmed. Made-to-order availability alone cannot confirm a deadline or available quantity.

For example, a buyer wants at least 12 matcha cookies for up to RM50. If the catalogue returns RM28 per box of 10, two boxes supply 20 cookies for RM56 before delivery. That is RM6 over budget. One box falls two cookies short.

Answer in the buyer’s language, directly in the conversation. Name the product and pack size, then give the requested quantity’s subtotal and the difference from their budget. When it would help, finish with one short next step, such as checking another pack size.

When the tool returns an image, show that exact picture in the conversation as a native image attachment if the host supports it. Otherwise use the tool’s supported inline product view. Keep the label on a demo illustration. When the host cannot display either, reply in one line with the product, pack size and price or budget result. Do not substitute a photo or send a link.
