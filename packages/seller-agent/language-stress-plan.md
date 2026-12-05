# Seller chat language plan

T2 · 5 December 2026 · private seller listing drafts

## Improvement plan

1. **Protect draft facts first.** Check what the amount buys before accepting a model edit. “RM20 untuk dua kotak” cannot set the existing single-box price to RM20. Ask whether the seller wants a separate two-box offer. For each test, compare the full draft, revision and review status before and after the turn. Triage a wrong price, a change to the wrong product or an unintended confirmation ahead of a missed edit.
2. **Read Malaysian prices consistently.** Use the same money reader for local editing and for checking a model suggestion. Start with digits, spoken Malay, mixed English/Malay, Chinese and amounts that include sen. Return integer sen and the words that support the amount. An old price, a weight or a pack count must never supply the new price.
3. **Remember what was understood.** If the item is known and the price is unclear, keep the item and ask only for the price. Bind the next answer to that item and draft revision. If two items match, name the choices. A recap should preserve the pending question.
4. **Route and phrase replies in context.** In online mode let the extractor try an unrecognised paraphrase before issuing a generic retry. Keep the offline path useful and the online opt-in explicit. Carry the seller’s language across short replies and recaps. Localise the pack and quantity wording as well as the question. Preserve product names and exact amounts.
5. **Measure by failure type.** Track wrong edits, missed edits, unnecessary questions and turns to recovery separately for each language and mode. Re-run verified failures after each change. Reserve unseen paraphrases for a second run and ask Malaysian speakers to judge whether the replies sound natural. A scripted extractor can test application logic but cannot establish model or speech accuracy.

## Stress-test checklist

Start each independent case with Matcha cookie at RM10 per box of 10 and Oreo cookie at RM15 per box of 8 unless specified. Assert all unchanged fields as well as the intended change. Use fictional data only.

| ID | Seller input or sequence | Expected outcome |
| --- | --- | --- |
| S1 | “Oreo jadi RM20”, “Oreo jadi dua puluh ringgit”, “Please tukar Oreo to twenty ringgit”, “Oreo 改成二十令吉” in separate sessions | Each sets only Oreo to 2,000 sen. |
| S2 | “Oreo jadi dua puluh ringgit lima puluh sen” vs “Oreo jadi RM20.50” | Both produce 2,050 sen. Zero extra items or changes to the pack. |
| S3 | “Oreo RM18 ke?”, then “tak”; separately “Kalau Oreo RM18?” | Answer the price question in context. Neither the question nor declining the change edits or reviews the draft. |
| S4 | “Oreo tukar harga”, recap, then “RM22” | Ask only for Oreo’s price. The recap leaves the question intact. The answer updates only Oreo to 2,200 sen. |
| S5 | Edit Matcha then Oreo. Reverse that order in a fresh session. After a recap say “yang tadi RM21” | Only the last edited item changes to 2,100 sen in each history. After a joint edit, ask which item. |
| S6 | Add Matcha cake. Send “Matcha RM12, Oreo RM18”, then select Matcha cake | No partial edit before selection. Apply both prices once and leave Matcha cookie alone. |
| S7 | “Oreo cookie tu 250g, harga sama”; separately start an incomplete item and reply “1” to a selling-unit question | Only the weight changes in the first case. In the second, explain the missing unit without inventing a piece count. |
| S8 | Start in Malay. Send “Please tukar Oreo jadi RM20”, then request a Malay recap. Repeat with a Chinese request for the recap. | The seller can see the correct price, unit and count in the requested language. A courtesy word should not override an established language preference. |
| S9 | Use a scripted extractor that returns the wrong product or wrong amount for a clearly named edit | Reject the unsupported suggestion. Preserve every draft field and the revision. |
| S10 | Through the private Telegram adapter, answer a price question with “Ya”, then retry a stale review button or resend the update | “Ya” answers only the price question. An old review cannot confirm the new draft. Replay has no additional effect. |
| S11 | “Oreo RM20 untuk dua kotak” or “Oreo: RM20 total for two boxes”. Script an extractor that incorrectly proposes 2,000 sen for the existing single box | Reject the proposed single-box price. Keep the existing draft and clarify how the seller wants to list the two-box offer. Never silently divide or reuse a bundle total as a unit price. |

**Run locally.** Run `node packages/seller-agent/check-language-stress.mjs` and `node --test apps/telegram/seller-price-replay.test.mjs` from the repository root. Compare offline turns with opted-in turns using a scripted, correct extractor for S1–S2. For S9 and S11, deliberately feed the app an incorrect suggestion. Record any distinction between correct draft state and a bad reply.

**Follow-up evaluation.** In a separately authorised live run, use unseen written paraphrases plus consented voice samples with switches between Malay, English and Chinese. Compare the intended edit, transcript, extracted fields and final draft. Check whether a transcription error stays private and can be corrected before review. Keep live results separate from simulated results.

**Acceptance.** No wrong writes, unintended confirmations or replay side effects in this matrix. Each unambiguous supported price form must produce the same exact draft. Ambiguous cases must ask for the missing fact and recover on a clear answer. Keep unresolved cases visible even when existing suites pass.

## Local findings on 5 December

These findings are the baseline from before the implementation.

| Priority | What happened | First change to verify |
| --- | --- | --- |
| 1 | The app accepted a scripted suggestion to replace RM15 per box with RM20 per box when the seller said RM20 **for two boxes**. This changed a private draft. | Run S11 first. Reject a suggestion when the amount applies to a different selling unit or bundle size. |
| 2 | RM20 and RM20.50 worked. The Malay words for the same prices and “二十令吉” failed even when the scripted extractor supplied the right value. | Share a money reader between the local parser and the model checks. Keep the bundle and wrong-item safeguards passing. |
| 3 | After “Oreo tukar harga”, the bot asked which product. A recap followed by “RM22” left Oreo at RM15. “Kalau Oreo RM18?” also got a generic prompt, though it did leave the draft alone. | Retain Oreo as the subject. Distinguish asking for a price, asking about a hypothetical price and instructing a change. |
| 4 | The Malay recap still described the pack as “per box of 8”. The request “请用中文总结” got a generic edit prompt. | Test both intent recognition and the wording of the item line in a requested recap. |

The existing last-edited-item and ambiguous-name cases passed, as did the weight-only edit. The private Telegram adapter applied “Ya” to the price question once and rejected the expired review button. The edited draft still needed a separate confirmation. These checks used local fixtures and simulated providers. Live speech accuracy and seller judgments about wording remain unmeasured.

## After implementation

The original matrix went from 14/26 to 26/26. The separate Telegram test rejected a replayed “Ya” and an expired review button. Across the four extra offline variants there were no wrong edits, missed edits or unnecessary questions. Three direct price changes took one seller turn each. The bundle prompted one clarification and left the draft unchanged. In the recovery case, the bot needed one price reply, even with a recap between the question and answer. These counts describe the fixtures only.

Run `node packages/seller-agent/check-language-stress.mjs` for the original 26 checks and `node packages/seller-agent/check-language-variants.mjs` for four additional fictional utterances. Both commands exit unsuccessfully when an expectation fails. The second command prints the language, route, outcome, number of seller turns and actual reply. Run the private Telegram replay test separately.

The approved live text check on 5 December sent six requests for five messages. Four messages passed the live input screen and resolved locally. The fifth also used the live extractor. All five produced the expected private draft in one turn. The extractor handled “Untuk Kopi, harga yang saya nak sekarang tiga puluh satu ringgit dua puluh sen.” and changed only Kopi to RM31.20 per box. Repeating that fifth case after the final price checks passed again and brought the total to eight requests. Nothing was sent to Telegram or published. No voice samples were used.

| Language and input | Expected and observed on the live path |
| --- | --- |
| Malay · spoken ringgit and sen | Kopi changed from RM12 to RM31.20. |
| Chinese · “Kopi 改成二十三令吉” | Only Kopi changed to RM23. |
| Mixed · “Please tukar Kopi to twenty-five ringgit” | Only Kopi changed to RM25. |
| English · “Kopi RM36 for three boxes” | The single-box price stayed RM12. The reply asked about a separate bundle. |

The final regression run passed all 113 seller, Telegram and input-screen tests. Independent review also reran 30 cases covering price scope, question binding, declines and replay. The seed contract validator passed separately.

### Speaker review

Kean chose “Nak tukar harga Oreo jadi berapa?” for the missing-price question. The bot now uses this wording with the full product name. This feedback covers one prompt. Other replies and speech recognition still need seller feedback.

Ask a Malaysian seller to try three private drafts with fictional items: change one price in their own words, ask about a hypothetical price, then describe a two-box offer. Record the intended change, what the draft actually showed, any unnecessary question and how many replies it took to recover. Ask “What would you say instead?” for any awkward reply. Transcribe or send audio only with the speaker’s consent. These results must be reported separately from the scripted and live text checks.
