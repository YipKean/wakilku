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

## Luna’s local results

On 5 December, 14 of 26 language checks passed and 12 failed. The separate Telegram replay scenario passed. All 97 seller, Telegram and input-screen regression tests passed. We repeated these checks against the application at `8d03bdc` with the reviewed test runner because the shared checkout changed during testing.

| Cases | Result |
| --- | --- |
| S1–S2 · Money | Digits worked in both modes. Spoken Malay amounts, including sen, and the Chinese “二十令吉” failed even with a correct scripted interpretation. English “twenty ringgit” succeeded with the scripted extractor. |
| S3–S4 · Questions and recovery | “Oreo RM18 ke?” and declining the change worked. “Kalau Oreo RM18?” drew a generic reply. After “Oreo tukar harga”, a recap and “RM22” left Oreo at RM15. |
| S5–S7 · Item and quantity | Both last-edit histories passed. The bot waited for a choice between two Matcha items before applying the batch. A weight-only edit preserved the price, and “1” did not invent a pack count. |
| S8 · Reply language | A Malay recap retained English pack wording. The Chinese recap request drew a generic edit prompt. |
| S9–S10 · Draft protection | Wrong item and wrong amount suggestions were rejected. In the private Telegram adapter, “Ya” applied the price once, the old review button expired and the revised draft still required confirmation. |
| S11 · Bundle price | **Fix first.** A scripted suggestion treated RM20 total for two boxes as RM20 per box. The application accepted it and changed the private draft. Nothing was published. |

The language runner exits with a failure status while any expectation fails. These results cover local text, scripted model output and a fake Telegram transport. They do not measure the live model, transcription quality or what sellers find natural.
