# Did the order come through?

[Play the 30-second judging film](media/wakilku-order-motion.mp4) · [English captions](media/wakilku-order-demo.en.vtt) · [Recorded order and bot replies](../video/public/order-demo/receipt.json)

Show one fictional baker, one buyer and one box of Matcha Cookies. The seller claims the preconfigured Ah Bakes shop, publishes from her private Telegram conversation and checks the buyer's request in that conversation. The buyer uses the published terms. The reference on the receipt ties the two sides together.

| Film clock | Judging question | What to point at |
| --- | --- | --- |
| 0:00–0:04.2 | 1 · Problem and solution fit | “Did that order come through?” A baker packing cookies needs to distinguish someone asking about a product from someone who submitted a request. |
| 0:04.2–0:09.5 | 2 · Build quality | The seller claims Ah Bakes and reviews RM28 for ten matcha cookies. The public catalogue returned zero products before the authenticated seller confirmed publication. |
| 0:09.5–0:14.5 | 3 · Novelty | The seller had entered “Matcha cookies RM28 per box of 10” and confirmed the private draft. In the same chat she sends `/publish`, checks the exact pack and price, then taps **Publish this listing**. That decision makes the product available to the buyer. |
| 0:14.5–0:21.6 | 4 · Real-world value | One buyer wants one box. The buyer confirms a request for one box of ten at RM28. The storefront API returns a receipt with status **requested**. The buyer now has a reference the baker can check. |
| 0:21.6–0:26.3 | 5 · Alignment with AI-Native Products & Operations | The workflow converts ordinary seller language into a structured listing. Human confirmation controls publication, and application code calculates the order total. The seller sends `/orders` in her private chat and sees the same request. The rehearsal used the offline chat parser. |
| 0:26.3–0:30 | 6 · Use of Codex | Codex wrote and ran the cross-channel rehearsal. It resubmitted the same buyer request, checked both receipts and matched the seller report to the stored record. Point to the identical references and the count of one. |

## How to present the evidence

The illustrated bakery, phone and receipt printer depict the recorded local transaction. The Telegram dialogue follows the bot transcript and the printed reference comes from the PostgreSQL-backed receipt. Use the six judging cues as presenter notes. The receipt in the film begins **78d04df7**. The rehearsal simulated Telegram transport and used a small demo adapter to translate the authenticated seller request list into the format expected by the bot. The buyer submission used the real storefront API. There is no checkout button in the current storefront UI.

If asked to repeat the check, follow the [rehearsal instructions](../video/rehearsal/README.md). A new run produces a new receipt. Match the buyer and seller references from that run. The registered command is **/orders**. An order request does not establish seller acceptance, paid status or fulfilment. The demo measures no time savings or adoption.
