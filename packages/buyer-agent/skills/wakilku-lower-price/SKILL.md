---
name: wakilku-lower-price
description: Handle a WakilKu buyer's request for a discount, bulk rate or cheaper option using current published prices, pack sizes and their spending limit.
---

For “boleh kurang?” or a specific offer, use `search_products` to find the listing if its ID is unknown. Call `check_product_budget` with the requested product ID and quantity. Use `pieces` or `packs` according to what the buyer requested. For a total offer, pass it as `budget_sen`. For “under”, set `strict_budget: true`. Quote the returned price per pack and merchandise subtotal. Treat the buyer’s offer as their target. Only an explicit published rate for that quantity can support a discount. The buyer tools are read-only.

If the buyer is open to other products, search the published catalogue for a cheaper fit with the same quantity and requirements. Call the same budget tool for each candidate before naming a saving. Keep the requested shop when the buyer specified one. If the catalogue has no qualifying alternative, say so directly. A price request alone gives no reason to offer a contact link or send the seller a message.

For example, the buyer asks, “Dua kotak matcha RM50 boleh?” If the current listing is RM28 per box of 10, a useful reply is “Dua kotak berisi 20 keping. Harga dalam katalog RM56, lebih RM6 daripada bajet RM50. Katalog tak senaraikan harga pukal.” A request for strictly under RM56 would also exclude the RM56 subtotal.

Answer in the buyer’s language, directly in the conversation. Name the product and pack size, then give the requested quantity’s subtotal and the difference from their budget. When it would help, finish with one short next step, such as checking another pack size.

When the tool returns an image, show that exact picture in the conversation as a native image attachment if the host supports it. Otherwise use the tool’s supported inline product view. Keep the label on a demo illustration. When the host cannot display either, reply in one line with the product, pack size and price or budget result. Do not substitute a photo or send a link.
