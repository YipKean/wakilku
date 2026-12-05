# Hybrid acceptance tests

[Central proposal](README.md) · [Imported A01–A17](../agamennon-codex/planning/acceptance.md)

All H tests are planned. Use fictional tenants, isolated reset and mock destinations. Record command, SHA, environment, actual result and mock/real mode. M1 requires H01–H04. M2 adds H05–H08. M3 adds the imported P0 tests with the channel amendments below.

| ID | Owners | Exercise | Required observation |
|---|---|---|---|
| H01 | T1/T2 | Import an authorised public page, repeat it, then change its price. Try blocked redirects, injected instructions and missing stock. | One private candidate per source item. Diff and provenance visible. No private-network fetch, invented stock, overwrite or publication. Manual fallback works. |
| H02 | All | Confirm Ah Bakes' Matcha Cookies at RM28 per box of 10. Ask Telegram before/after publication, then withdraw while index lags. | Same canonical ID and current price in both channels. Hidden before publication and after withdrawal. Another shop and buyer cannot see private fields. |
| H03 | T2/T3 | “Nak beli”, “Ada stok?”, “No Instagram please”, ambiguous “help”, a quoted social request, a malicious listing and a failed search. | No unsolicited PWA/social links, human offer, contact buttons, lead or referral. Clarify ambiguous intent neutrally. |
| H04 | All | Ask for Instagram, then separately request human support. Retry the action and try an expired button in another chat. | Only the requested destination appears. No automatic contact. Count a referral only on observable activation, once. No identity sent or sale inferred. |
| H05 | All | Seller speaks Kak Siti's listing. Buyer claims owner status and offers RM1. Then offers RM30 for three packs and insists after counter. | Review RM15 each, RM12 each for 3+, stock 20. RM1 denied. RM36 counter. Exactly one eligible seller notification. Duplicate, quota and cooldown cases suppressed. |
| H06 | All | Seller approves RM30 for that buyer and quantity. Buyer confirms checkout twice. Also test changed cart, expired quote and simultaneous last-unit purchases. | One order pending payment for 3000 sen, stock 17. One-use exception consumed. Other buyer gets RM36. Stale terms require fresh review. No oversell. |
| H07 | T1/T2/T3 | Claim payment, submit synthetic receipt, replay seller verification, cancel/expire unpaid orders twice. | Claim cannot mark paid. Receipt enters review. Only authorised verification or labelled trusted mock marks paid. Restore eligible stock once. Never expire a paid order. |
| H08 | All | Reset and repeat the three-minute Telegram demo twice. Separately replay publication and fail one consumer. | Redacted evidence matches committed decisions and acknowledged sends. One campaign draft and current index entry after recovery. No secrets, private floors or receipt images in public views. |

## Seller confirmation

T1 and T2 must run this check for seller text and voice under A03/A05. It remains planned.

1. Enter “ayam potong empat RM10, satu ekor RM28”. Show both options in a private draft, priced at 1,000 and 2,800 sen respectively. Ask what the RM10 portion includes if the selling unit is unclear. Never assume “suku ekor” or divide the price by four.
2. Even with a clear transcript and both screening scores at zero, show each option, selling unit and price. Ask the seller to confirm the exact revision. Silence, a spoken “yes” or a model tool call leaves the public catalogue unchanged.
3. Edit a price or unit. Reject confirmation of the old revision and show the revised listing for fresh confirmation. Only the authenticated seller’s confirmation of the current revision can publish or update the listing. An identical retry applies the change once.

## Screening coverage

Run [G0–G4](decisions/0002-input-screen.md) with the H tests. Verify both early interception and forced classifier misses. An intercepted prompt does not demonstrate a backend denial.

## Imported criteria

A01/A03 cover PWA setup and seller Live. A09 uses the Telegram buyer journey with shared voice tooling. A11/A16 require an explicit buyer request before social contact. Exercise the requested referral and the in-bot order as separate runs. Report channel amendments and any unmet original criterion. A10/A17 and real publishing remain separate stretch results. A text or mocked-media run cannot pass a real Live criterion.

The cookie fixture is made to order and has no stock count. Use it for discovery. Use a separate stocked kerepek fixture for checkout. The supplied example.com link proves no WhatsApp integration.
